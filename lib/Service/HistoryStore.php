<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Service;

use OCA\Knorke\AppInfo\Application;
use OCA\Knorke\BackgroundJob\HistoryForgetJob;
use OCA\Knorke\Db\BoardStore;
use OCA\Knorke\Db\ItemStore;
use OCA\Knorke\Db\ShareStore;
use OCA\Knorke\Db\VoteStore;
use OCA\Knorke\Exception\HttpError;
use OCP\AppFramework\Db\TTransactional;
use OCP\BackgroundJob\IJobList;
use OCP\Comments\IComment;
use OCP\Comments\ICommentsManager;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IAppConfig;
use OCP\IConfig;
use OCP\IDBConnection;
use Psr\Log\LoggerInterface;

/**
 * Board history (factory job 287, routes 67–71): saved states of a board in
 * the app data folder of Knorke (IAppData, like ShapeLibStore): no table, so
 * no migration and no version jump.
 *
 * Folder FOLDER + <board id>; per state <sid>.meta.json {id, at (ms), kind
 * "auto"|"named", name, by (uid or null), rev, metaRev, sketch} (what the
 * list reads) and <sid>.state.json (the JSON {title, meta, items,
 * comments, vote}). sid = a random 15-digit number (SID_RE, checked before
 * any file is touched; nothing of a path ever comes from a request).
 *
 * A state holds:
 *  - items: every live row with the columns of ROW_COLS as stored (data and
 *    style as their JSON text), never a lock; a sticky note that private
 *    writing hides at that moment (PrivateWriting::hides for anyone but its
 *    author) is left out, so its text never lands in a state, and a
 *    connector end at it becomes a free point, as when the note is deleted
 *    (freeEnds; load() does the same for states from before that);
 *  - meta: only META_KEEP of meta.json (tags, slides, the AI switch) and
 *    meta.vote while it is closed (its results), never timer, summon,
 *    private writing, the comments counter;
 *  - comments: every comment of the board (ICommentsManager, verb comment):
 *    id, parent, actor, message, time (s), the knorke meta data;
 *  - vote: the closed session row of meta.vote.sid (config, results,
 *    voters, started_by/at, closed_at), or null.
 * The sketch is BoardSketch::of over the captured rows (numbers and colours).
 *
 * Automatic states (HistoryJob, at most one per AUTO_GAP_MS and only when
 * rev changed since the newest one; job 319: one more at each reveal of
 * private writing, cause "reveal", which the hourly rhythm ignores) are kept
 * by prune(): every one younger
 * than KEEP_ALL_MS, of the older ones up to KEEP_DAYS_MS the newest per UTC
 * day, nothing older. Named states stay until deleted, NAMED_MAX per board.
 *
 * Rights (every public method with a Principal): Principal::canModerate()
 * (owner, share with moderate), else 403 forbidden; the caller has checked
 * the access to the board (Access::forUser: a stranger 404).
 *
 * Deleted accounts (forgetAccount): a state keeps the uid of a comment's
 * author and of its mentions, and reactions under a key made from the uid,
 * so in a copy they would belong to an account created later with the same
 * uid. The states taken before the deletion are therefore rewritten as the
 * live board is (author and mention "deleted_users", Reactions::forget).
 * There can be many and large ones, so the deletion only stores the uid
 * (app config FORGET + hash, {uid, at, after, failed}) and queues
 * HistoryForgetJob, which works through the folders (forgetPending); until
 * a file is rewritten, load() does it in memory. A file that cannot be read
 * or written stays on the list and is tried again every day (CleanupJob).
 *
 * restore() makes a new board of the restoring account in ONE transaction:
 * the items with their ids, group, data (reactions too) and author, no lock;
 * meta as above; the closed vote as a new closed session row (meta.vote.sid
 * the new id); the comments with their author, time, text and meta data
 * (resolved stays), replies under the new first comment. Nobody is notified:
 * Knorke's own notifications are not called, and Nextcloud's comments app
 * notifies mentions only for files.
 */
class HistoryStore {
    use TTransactional;

    public const FOLDER = 'history_';
    public const NAMED_MAX = 20;
    public const NAME_MAX = 100;
    /** An automatic state at most every 55 minutes (the trigger asks hourly). */
    public const AUTO_GAP_MS = 55 * 60 * 1000;
    /** A reveal state (job 319) at most once a minute per board. */
    public const REVEAL_GAP_MS = 60 * 1000;
    /** meta.json `cause` of an automatic state taken at a reveal (job 319). */
    public const CAUSE_REVEAL = 'reveal';
    public const KEEP_ALL_MS = 24 * 3600 * 1000;
    public const KEEP_DAYS_MS = 30 * 24 * 3600 * 1000;
    public const SID_RE = '/^[1-9][0-9]{14}$/D';
    /** App config key prefix of a deleted account whose states are not all rewritten yet. */
    public const FORGET = 'history_forget_';
    /** Keys of meta.json a state keeps (meta.vote only while closed). */
    public const META_KEEP = ['tags', 'slides', 'ai'];
    /** Columns of a captured row. */
    public const ROW_COLS = ['id', 'type', 'parent_id', 'z', 'x', 'y', 'w', 'h', 'rotation', 'data', 'style', 'start_item', 'end_item',
        'group_id', 'created_by', 'created_at'];

    /** What freeEnds needs of an item that is not in a state. */
    private const BOX_COLS = ['id', 'parent_id', 'x', 'y', 'w', 'h', 'rotation'];

    private const META = '.meta.json';
    private const DATA = '.state.json';
    private const JSON_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION | JSON_THROW_ON_ERROR
        | JSON_INVALID_UTF8_SUBSTITUTE;

    /** Tests only: the candidates of newId() instead of random_int. */
    public ?\Closure $idSource = null;

    public function __construct(
        private IAppData $appData,
        private IDBConnection $db,
        private BoardStore $boards,
        private ItemStore $items,
        private VoteStore $votes,
        private ICommentsManager $comments,
        private Limits $limits,
        private IConfig $config,
        private ShareStore $shares,
        private IAppConfig $appConfig,
        private IJobList $jobs,
        private LoggerInterface $logger,
    ) {
    }

    // ── Routes ─────────────────────────────────────────────────────────────

    /**
     * Route 67: the states, newest first.
     *
     * @return list<array{id: string, at: int, kind: string, name: ?string, sketch: list<mixed>}>
     */
    public function listFor(Principal $p, int $board): array {
        self::requireModerator($p);
        return array_map(static fn (array $m): array => [
            'id' => $m['id'], 'at' => $m['at'], 'kind' => $m['kind'], 'name' => $m['name'], 'sketch' => $m['sketch'],
        ], $this->metas($board));
    }

    /**
     * Route 68: a named state of the board as it is now.
     *
     * @throws HttpError 403 forbidden, 400 bad_name, 409 history_full, 404 not_found
     */
    public function createNamed(Principal $p, int $board, mixed $name, int $nowMs): array {
        self::requireModerator($p);
        $clean = Input::title($name, self::NAME_MAX);
        if ($clean !== null && !$this->db->supports4ByteText()) {
            $clean = Input::bmp($clean);
        }
        if ($clean === null || $clean === '') {
            throw new HttpError(400, 'bad_name', 'The name must have 1–' . self::NAME_MAX . ' characters and no control characters.');
        }
        $named = count(array_filter($this->metas($board), static fn (array $m): bool => $m['kind'] === 'named'));
        if ($named >= self::NAMED_MAX) {
            throw new HttpError(409, 'history_full', 'A board keeps at most ' . self::NAMED_MAX . ' named states.');
        }
        $m = $this->capture($board, 'named', $clean, $p->uid, $nowMs) ?? throw new HttpError(404, 'not_found');
        return ['id' => $m['id'], 'at' => $m['at'], 'kind' => $m['kind'], 'name' => $m['name'], 'sketch' => $m['sketch']];
    }

    /**
     * Route 69: a state for the read-only view, in the form of a snapshot
     * (SyncService::snapshotJson): role view, no comments, no author or time
     * of an item, no lock, meta with the tags only.
     *
     * @throws HttpError 403 forbidden, 404 not_found
     */
    public function showJson(Principal $p, int $board, mixed $sid, string $epoch, int $nowMs): string {
        self::requireModerator($p);
        [$meta, $state] = $this->load($board, $sid);
        $tags = $state['meta']['tags'] ?? null;
        $boardMeta = is_array($tags) && $tags !== [] ? ['tags' => $tags] : new \stdClass();
        $head = [
            'proto' => Application::PROTOCOL, 'epoch' => $epoch, 'now' => $nowMs, 'rev' => (int)$meta['rev'], 'minRev' => 0, 'schema' => 1,
            'board' => ['id' => $board, 'title' => (string)($state['title'] ?? ''), 'role' => 'view', 'metaRev' => (int)$meta['metaRev'], 'meta' => $boardMeta],
            'me' => ['pid' => $p->pid, 'name' => $p->displayName, 'role' => 'view', 'guest' => false, 'mod' => false, 'source' => $p->source()],
            'state' => ['id' => $meta['id'], 'at' => $meta['at'], 'kind' => $meta['kind'], 'name' => $meta['name']],
        ];
        $json = substr(json_encode($head, self::JSON_FLAGS), 0, -1) . ',"items":[';
        $first = true;
        foreach ($state['items'] ?? [] as $row) {
            if (!is_array($row)) {
                continue;
            }
            $json .= ($first ? '' : ',') . ItemStore::itemJson($row);
            $first = false;
        }
        return $json . ']}';
    }

    /**
     * Route 70: delete a named state (an automatic one: 409 history_auto).
     *
     * @throws HttpError 403 forbidden, 404 not_found, 409 history_auto
     */
    public function deleteNamed(Principal $p, int $board, mixed $sid): void {
        self::requireModerator($p);
        $meta = $this->meta($board, $sid) ?? throw new HttpError(404, 'not_found');
        if ($meta['kind'] !== 'named') {
            throw new HttpError(409, 'history_auto', 'Automatic states cannot be deleted.');
        }
        $this->removeState($this->folder($board, false), $meta['id']);
    }

    /**
     * Route 71: a new board of the restoring account from the state (see the
     * class comment). The running board is never touched.
     *
     * @return int the new board id
     * @throws HttpError 403 forbidden, 404 not_found, 400 bad_request|title_required, 429 rate_limited
     */
    public function restore(Principal $p, int $board, mixed $sid, mixed $title, int $nowMs): int {
        self::requireModerator($p);
        $uid = $p->uid ?? throw new HttpError(403, 'forbidden');
        $clean = Input::title($title, Limits::MAX_TITLE);
        if ($clean !== null && !$this->db->supports4ByteText()) {
            $clean = Input::bmp($clean);
        }
        if ($clean === null) {
            throw new HttpError(400, 'bad_request', 'The title must have 1–' . Limits::MAX_TITLE . ' characters and no control characters.');
        }
        if ($clean === '') {
            throw new HttpError(400, 'title_required');
        }
        [, $state] = $this->load($board, $sid);
        if ($this->boards->countOwned($uid) >= $this->limits->maxBoardsPerOwner()) {
            throw new HttpError(429, 'rate_limited', 'You have reached the maximum number of boards.');
        }
        $who = $this->knownPrincipals($board, $state, $p->id);
        $secret = $this->config->getSystemValueString('secret');
        return $this->atomic(function () use ($uid, $clean, $state, $nowMs, $board, $who, $secret): int {
            $new = $this->boards->createBoard($uid, $clean, $nowMs);
            $this->items->lockAndBumpRev($new, $nowMs);
            // reactions are keyed by the pid, which depends on the board: old pid → principal → new pid
            $pids = [];
            foreach ($who as $principal) {
                $pids['p' . Access::derivePid($secret, $board, $principal)] = 'p' . Access::derivePid($secret, $new, $principal);
            }
            $count = 0;
            $bytes = 0;
            foreach ($state['items'] ?? [] as $row) {
                if (!is_array($row) || !is_string($row['id'] ?? null)) {
                    continue;
                }
                $row['data'] = self::rekeyReactions($row['data'] ?? null, $pids);
                $this->items->insertHistoryRow($new, $row, 1, 'u:' . $uid, $nowMs);
                $count++;
                $bytes += strlen((string)($row['data'] ?? '')) + strlen((string)($row['style'] ?? ''));
            }
            $this->items->addItemCount($new, $count, $bytes);
            $meta = is_array($state['meta'] ?? null) ? $state['meta'] : [];
            $vote = is_array($state['vote'] ?? null) ? $state['vote'] : null;
            if (isset($meta['vote']) && $vote !== null) {
                $meta['vote']['sid'] = $this->votes->insertClosed($new, $vote);
            } else {
                unset($meta['vote']);
            }
            $n = $this->copyComments($new, is_array($state['comments'] ?? null) ? $state['comments'] : []);
            if ($n > 0) {
                $meta['comments'] = $n;
            }
            if ($meta !== []) {
                $this->boards->writeMeta($new, null, json_encode($meta, self::JSON_FLAGS), $nowMs);
            }
            return $new;
        }, $this->db);
    }

    // ── Automatic states and clean-up ──────────────────────────────────────

    /**
     * HistoryJob: an automatic state when the board changed since the newest
     * one and that one is at least AUTO_GAP_MS old; then prune().
     *
     * @return bool a state was written
     */
    public function autoCapture(int $board, int $nowMs): bool {
        $head = $this->items->readRev($board);
        if ($head === null) {
            return false;
        }
        [$newest, $hourly] = $this->newestAuto($board);
        // job 319: the gap counts from the newest hourly state (a reveal state does not shift the
        // rhythm); no state when the newest automatic one of any cause already holds this rev
        $written = false;
        if (($newest === null || (int)$newest['rev'] !== $head['rev'])
            && ($hourly === null || $nowMs - (int)$hourly['at'] >= self::AUTO_GAP_MS)) {
            $written = $this->capture($board, 'auto', null, null, $nowMs) !== null;
        }
        $this->prune($board, $nowMs);
        return $written;
    }

    /**
     * When HistoryJob looks at the board again (ms): once the hourly gap is
     * over when a change waits for it, or AUTO_GAP_MS after the newest
     * automatic state, because HistoryTrigger's mark may have swallowed
     * changes meanwhile. null: that state is older and holds the board as it is.
     */
    public function nextAuto(int $board, int $nowMs): ?int {
        $head = $this->items->readRev($board);
        [$newest, $hourly] = $this->newestAuto($board);
        if ($head === null || $newest === null) {
            return null;
        }
        $same = (int)$newest['rev'] === $head['rev'];
        $due = (int)(($same ? $newest : $hourly)['at'] ?? 0) + self::AUTO_GAP_MS;
        return $same && $due <= $nowMs ? null : max($due, $nowMs);
    }

    /** @return array{0: ?array, 1: ?array} the newest automatic state of any cause, and the newest hourly one */
    private function newestAuto(int $board): array {
        $newest = null;
        foreach ($this->metas($board) as $m) {
            if ($m['kind'] !== 'auto') {
                continue;
            }
            $newest ??= $m;
            if ($m['cause'] === null) {
                return [$newest, $m];
            }
        }
        return [$newest, null];
    }

    /**
     * Job 319: an automatic state right after a reveal of private writing
     * (ModerationService, after the COMMIT), cause "reveal", at most one per
     * REVEAL_GAP_MS; then prune(). A failure throws: the caller logs it.
     *
     * @return bool a state was written
     */
    public function revealCapture(int $board, int $nowMs): bool {
        foreach ($this->metas($board) as $m) {
            if ($m['cause'] === self::CAUSE_REVEAL) {
                if ($nowMs - (int)$m['at'] < self::REVEAL_GAP_MS) {
                    return false;
                }
                break;
            }
        }
        $written = $this->capture($board, 'auto', null, null, $nowMs, self::CAUSE_REVEAL) !== null;
        $this->prune($board, $nowMs);
        return $written;
    }

    /** Deletes the automatic states prune rules no longer keep (see the class comment). */
    public function prune(int $board, int $nowMs): int {
        $folder = $this->folder($board, false);
        if ($folder === null) {
            return 0;
        }
        $days = [];
        $n = 0;
        foreach ($this->metas($board) as $m) {
            if ($m['kind'] !== 'auto') {
                continue;
            }
            $age = $nowMs - (int)$m['at'];
            if ($age < self::KEEP_ALL_MS) {
                continue;
            }
            $day = gmdate('Y-m-d', intdiv((int)$m['at'], 1000));
            if ($age < self::KEEP_DAYS_MS && !isset($days[$day])) {
                $days[$day] = true;
                continue;
            }
            $this->removeState($folder, $m['id']);
            $n++;
        }
        return $n;
    }

    /** CleanupJob (daily): prune() for every board with states; the folder of a board that is gone goes. */
    public function pruneAll(int $nowMs): int {
        $n = 0;
        foreach ($this->folders() as $board => $folder) {
            if ($this->boards->findBoard($board) === null) {
                $folder->delete();
                $n++;
                continue;
            }
            $n += $this->prune($board, $nowMs);
        }
        return $n;
    }

    /** @return array<int, ISimpleFolder> board id => folder, ascending */
    private function folders(): array {
        $out = [];
        foreach ($this->appData->getDirectoryListing() as $folder) {
            $id = substr($folder->getName(), strlen(self::FOLDER));
            if (str_starts_with($folder->getName(), self::FOLDER) && preg_match('/^[1-9][0-9]{0,17}$/D', $id) === 1) {
                $out[(int)$id] = $folder;
            }
        }
        ksort($out);
        return $out;
    }

    // ── Deleted accounts (class comment) ───────────────────────────────────

    /** The account $uid was deleted (UserDeletedListener, OrphanReconciler). */
    public function forgetAccount(string $uid, int $nowMs): void {
        if ($uid === '') {
            return;
        }
        $this->saveForget(['uid' => $uid, 'at' => $nowMs, 'after' => 0, 'failed' => []]);
        $this->jobs->add(HistoryForgetJob::class);
    }

    /** CleanupJob: queues the job again while states wait for it (a file that failed, a job that died). */
    public function resumeForget(): void {
        if ($this->pendingForgets() !== []) {
            $this->jobs->add(HistoryForgetJob::class);
        }
    }

    /**
     * HistoryForgetJob: rewrites the waiting states board by board while
     * $inTime() holds.
     *
     * @param callable(): bool $inTime
     * @return bool boards are left that were not tried yet: go on soon
     */
    public function forgetPending(callable $inTime): bool {
        // a long-running worker does not see the entries of other processes otherwise
        $this->appConfig->clearCache();
        $pending = $this->pendingForgets();
        if ($pending === []) {
            return false;
        }
        $folders = $this->folders();
        foreach ($pending as $entry) {
            $scan = $entry['after'] !== null;
            $todo = $scan
                ? array_filter(array_keys($folders), static fn (int $b): bool => $b > $entry['after'])
                : array_values(array_intersect($entry['failed'], array_keys($folders)));
            $failed = $scan ? $entry['failed'] : [];
            foreach (array_values($todo) as $i => $board) {
                if (!$inTime()) {
                    if ($scan) {
                        $this->saveForget(['failed' => $failed] + $entry, $entry['at']);
                        return true;
                    }
                    // the rest of the failed ones first next time
                    $failed = [...array_slice($todo, $i), ...$failed];
                    break;
                }
                if (!$this->forgetInBoard($board, $folders[$board], $entry['uid'], $entry['at'])) {
                    $failed[] = $board;
                }
                if ($scan) {
                    $entry['after'] = $board;
                }
            }
            $this->saveForget($failed === [] ? null : ['after' => null, 'failed' => $failed] + $entry, $entry['at'], $entry['uid']);
        }
        return false;
    }

    /** Rewrites the states of one board taken up to $at; false when a file could not be read or written. */
    private function forgetInBoard(int $board, ISimpleFolder $folder, string $uid, int $at): bool {
        $ok = true;
        try {
            foreach ($folder->getDirectoryListing() as $file) {
                $name = $file->getName();
                $sid = substr($name, 0, -strlen(self::META));
                if (!str_ends_with($name, self::META) || preg_match(self::SID_RE, $sid) !== 1) {
                    continue;
                }
                try {
                    $meta = self::validMeta($file->getContent(), $sid);
                    if ($meta === null || $meta['at'] > $at) {
                        continue;
                    }
                    $data = $folder->getFile($sid . self::DATA);
                    $raw = $data->getContent();
                    // most states never knew the account: decode only those that name it
                    if (!str_contains($raw, json_encode($uid, self::JSON_FLAGS)) && !str_contains($raw, $this->reactKey($board, $uid))) {
                        continue;
                    }
                    // a broken file has nothing to rewrite: load() answers 404 for it
                    $state = json_decode($raw, true);
                    if (is_array($state) && $this->forgetInState($state, $board, $uid)) {
                        $data->putContent(json_encode($state, self::JSON_FLAGS));
                    }
                } catch (NotFoundException) {
                    // deleted meanwhile
                } catch (\Throwable $e) {
                    $ok = false;
                    $this->logger->warning('Knorke: a history state of a deleted account could not be rewritten, next try tomorrow', ['exception' => $e, 'app' => Application::APP_ID, 'board' => $board, 'state' => $sid]);
                }
            }
        } catch (NotFoundException) {
            // the board was deleted meanwhile
        } catch (\Throwable $e) {
            $ok = false;
            $this->logger->warning('Knorke: the history states of a board could not be listed, next try tomorrow', ['exception' => $e, 'app' => Application::APP_ID, 'board' => $board]);
        }
        return $ok;
    }

    /** Takes the deleted account $uid out of a decoded state; true when something changed. */
    private function forgetInState(array &$state, int $board, string $uid): bool {
        $changed = false;
        foreach (is_array($state['comments'] ?? null) ? $state['comments'] : [] as $i => $c) {
            if (!is_array($c)) {
                continue;
            }
            if (($c['actorType'] ?? null) === CommentService::USER_ACTOR && ($c['actorId'] ?? null) === $uid) {
                $c['actorType'] = $c['actorId'] = ICommentsManager::DELETED_USER;
                $changed = true;
            }
            $new = is_string($c['message'] ?? null) && is_array($c['knorke'] ?? null)
                ? CommentService::withoutMention($c['message'], $c['knorke'], $uid) : null;
            if ($new !== null) {
                [$c['message'], $c['knorke']] = $new;
                $changed = true;
            }
            $state['comments'][$i] = $c;
        }
        $key = $this->reactKey($board, $uid);
        $gone = Reactions::goneKey();
        foreach (is_array($state['items'] ?? null) ? $state['items'] : [] as $i => $row) {
            $data = is_array($row) ? ($row['data'] ?? null) : null;
            $new = is_string($data) && str_contains($data, $key) ? Reactions::forget($data, $key, $gone) : null;
            if ($new !== null) {
                $state['items'][$i]['data'] = $new;
                $changed = true;
            }
        }
        return $changed;
    }

    private function reactKey(int $board, string $uid): string {
        return Reactions::keyOf(Access::derivePid($this->config->getSystemValueString('secret'), $board, 'u:' . $uid));
    }

    /** @return list<array{uid: string, at: int, after: ?int, failed: list<int>}> */
    private function pendingForgets(): array {
        $out = [];
        foreach ($this->appConfig->getAllValues(Application::APP_ID, self::FORGET) as $value) {
            $e = is_array($value) ? $value : json_decode((string)$value, true);
            if (is_array($e) && is_string($e['uid'] ?? null) && is_int($e['at'] ?? null)) {
                $out[] = [
                    'uid' => $e['uid'], 'at' => $e['at'], 'after' => is_int($e['after'] ?? null) ? $e['after'] : null,
                    'failed' => array_values(array_filter(is_array($e['failed'] ?? null) ? $e['failed'] : [], 'is_int')),
                ];
            }
        }
        return $out;
    }

    /**
     * Stores an entry; null removes that of $uid. $at: only while the stored
     * one is still that deletion's (the uid may have been deleted once more).
     */
    private function saveForget(?array $entry, ?int $at = null, ?string $uid = null): void {
        $key = self::FORGET . sha1($entry['uid'] ?? (string)$uid);
        if ($at !== null) {
            $this->appConfig->clearCache();
            $cur = json_decode($this->appConfig->getValueString(Application::APP_ID, $key, '', true), true);
            if (($cur['at'] ?? null) !== $at) {
                return;
            }
        }
        if ($entry === null) {
            $this->appConfig->deleteKey(Application::APP_ID, $key);
        } else {
            $this->appConfig->setValueString(Application::APP_ID, $key, json_encode($entry, self::JSON_FLAGS), true);
        }
    }

    /** BoardService::deleteBoard: the states of a deleted board go with it. */
    public function deleteBoard(int $board): void {
        $this->folder($board, false)?->delete();
    }

    // ── Capture and storage ────────────────────────────────────────────────

    /**
     * Writes a state of $board as it is now.
     *
     * @return array|null its meta; null = no such board
     */
    public function capture(int $board, string $kind, ?string $name, ?string $by, int $nowMs, ?string $cause = null): ?array {
        $head = $this->items->readRev($board);
        $row = $head === null ? null : $this->boards->meta($board);
        if ($row === null) {
            return null;
        }
        $meta = MetaService::decode($row['meta']);
        $priv = PrivateWriting::state($meta);
        if ($priv !== null && $priv['scope'] === 'frame') {
            // job 319: notes in frames inside the frame of private writing are covered too (job 290)
            $priv = PrivateWriting::withFrames($priv, $this->items->liveFrameParents($board));
        }
        $rows = [];
        $styles = [];
        $hidden = [];
        foreach ($this->items->historyRows($board) as $r) {
            // a note private writing hides from anyone but its author never lands in a state
            if (PrivateWriting::hides($priv, '', $r)) {
                $hidden[(string)$r['id']] = array_intersect_key($r, array_flip(self::BOX_COLS));
                continue;
            }
            $keep = [];
            foreach (self::ROW_COLS as $c) {
                $keep[$c] = $r[$c] ?? null;
            }
            $rows[] = $keep;
            $styles[(string)$r['id']] = $r['style'] === null ? null : (string)$r['style'];
        }
        if ($hidden !== []) {
            $rows = self::freeEnds($rows, $hidden);
        }
        $boxes = array_values(array_filter($rows, static fn (array $r): bool => $r['type'] !== 'connector'));
        $sketch = BoardSketch::of($boxes, static fn (array $ids): array => array_intersect_key($styles, array_flip($ids)));
        $kept = array_intersect_key($meta, array_flip(self::META_KEEP));
        $vote = null;
        $mv = $meta['vote'] ?? null;
        if (is_array($mv) && ($mv['state'] ?? null) === 'closed') {
            $kept['vote'] = $mv;
            if (is_int($mv['sid'] ?? null)) {
                $vote = $this->votes->closedRow($board, $mv['sid']);
            }
        }
        $state = [
            'title' => $row['title'], 'meta' => $kept, 'items' => $rows,
            'comments' => $this->commentsOf($board), 'vote' => $vote,
        ];
        $folder = $this->folder($board, true);
        $id = $this->newId($folder);
        $info = [
            'id' => $id, 'at' => $nowMs, 'kind' => $kind, 'name' => $name, 'by' => $by,
            'rev' => $head['rev'], 'metaRev' => $row['meta_rev'], 'sketch' => $sketch,
        ];
        if ($cause !== null) {
            $info['cause'] = $cause;
        }
        $folder->newFile($id . self::DATA, json_encode($state, self::JSON_FLAGS));
        $folder->newFile($id . self::META, json_encode($info, self::JSON_FLAGS));
        return $info;
    }

    /**
     * The rows of a state with every connector end at an item of $gone (its
     * box, BOX_COLS) as a free point at the anchor (Connectors::anchorPoint,
     * SyncService's rule 14 when an item is deleted).
     *
     * @param list<array<string, mixed>> $rows
     * @param array<string, array<string, mixed>> $gone id => row
     * @return list<array<string, mixed>>
     */
    private static function freeEnds(array $rows, array $gone): array {
        $all = array_column($rows, null, 'id') + $gone;
        foreach ($rows as $i => $row) {
            foreach (['start', 'end'] as $which) {
                $target = $gone[(string)($row[$which . '_item'] ?? '')] ?? null;
                if (($row['type'] ?? null) !== 'connector' || $target === null) {
                    continue;
                }
                // objects stay objects: an empty map must not turn into a list
                $data = json_decode((string)($row['data'] ?? ''));
                $ep = $data instanceof \stdClass ? Connectors::endpoint((array)($data->$which ?? null)) : null;
                if (!isset($ep['item'])) {
                    continue;
                }
                $off = ['x' => 0.0, 'y' => 0.0];
                $up = $target['parent_id'] ?? null;
                for ($n = 0; $up !== null && isset($all[$up]) && $n < SyncService::MAX_ANCESTORS; $n++) {
                    $off = ['x' => $off['x'] + (float)$all[$up]['x'], 'y' => $off['y'] + (float)$all[$up]['y']];
                    $up = $all[$up]['parent_id'] ?? null;
                }
                [$x, $y] = Connectors::anchorPoint($target + ['r' => (float)$target['rotation']], $off, $ep);
                $data->$which = ['x' => $x, 'y' => $y];
                $row['data'] = ItemStore::obj((array)$data);
                $row[$which . '_item'] = null;
                $rows[$i] = $row;
            }
        }
        return $rows;
    }

    /**
     * A state from before freeEnds: connector ends at notes that private
     * writing kept out of it. The board still knows where most of them lie
     * (deleted ones too, until the clean-up); a connector whose note it no
     * longer knows is left out, nobody would see it.
     */
    private function repairEnds(int $board, array $items): array {
        $rows = array_values(array_filter($items, static fn (mixed $r): bool => is_array($r) && is_string($r['id'] ?? null)));
        $ids = array_fill_keys(array_column($rows, 'id'), true);
        $lost = [];
        foreach ($rows as $row) {
            foreach (['start_item', 'end_item'] as $c) {
                if (($row['type'] ?? null) === 'connector' && is_string($row[$c] ?? null) && !isset($ids[$row[$c]])) {
                    $lost[$row[$c]] = true;
                }
            }
        }
        if ($lost === []) {
            return $rows;
        }
        $rows = self::freeEnds($rows, $this->items->loadItems($board, array_map('strval', array_keys($lost))));
        return array_values(array_filter($rows, static fn (array $r): bool => ($r['type'] ?? null) !== 'connector'
            || (!isset($lost[$r['start_item'] ?? '']) && !isset($lost[$r['end_item'] ?? '']))));
    }

    /** @return list<array<string, mixed>> the comments of the board for a state */
    private function commentsOf(int $board): array {
        $out = [];
        foreach ($this->comments->getForObject(CommentService::OBJECT_TYPE, (string)$board) as $c) {
            if ($c->getVerb() !== CommentService::VERB) {
                continue;
            }
            $out[] = [
                'id' => $c->getId(), 'parent' => $c->getParentId(), 'actorType' => $c->getActorType(), 'actorId' => $c->getActorId(),
                'message' => $c->getMessage(), 'at' => $c->getCreationDateTime()->getTimestamp(),
                'knorke' => ($c->getMetaData() ?? [])[CommentService::META_KEY] ?? null,
            ];
        }
        // first comments before their replies, oldest first (ids grow)
        usort($out, static fn (array $a, array $b): int => (int)$a['id'] <=> (int)$b['id']);
        return $out;
    }

    /**
     * The principal ids a reaction key of board $board can belong to: the
     * authors of the state's items and comments, the board owner, its members
     * (any link state), the accounts it is shared with directly and the
     * restoring principal. Members of a shared group or team who wrote
     * nothing are not known here. A key of anybody else is dropped
     * by rekeyReactions (nobody could take it back in the copy).
     *
     * @return list<string>
     */
    private function knownPrincipals(int $board, array $state, string $restorer): array {
        $ids = [$restorer => true];
        foreach ($state['items'] ?? [] as $row) {
            if (is_array($row) && is_string($row['created_by'] ?? null) && $row['created_by'] !== '') {
                $ids[$row['created_by']] = true;
            }
        }
        foreach ($state['comments'] ?? [] as $c) {
            if (is_array($c) && is_string($c['actorId'] ?? null)) {
                $kind = ($c['actorType'] ?? '') === CommentService::GUEST_ACTOR ? 'g:' : 'u:';
                $ids[$kind . $c['actorId']] = true;
            }
        }
        $owner = $this->boards->findBoard($board)['owner'] ?? null;
        if (is_string($owner) && $owner !== '') {
            $ids['u:' . $owner] = true;
        }
        foreach ($this->boards->validMembers($board, 0) as $m) {
            $ids['u:' . $m['uid']] = true;
        }
        foreach ($this->shares->forBoard($board) as $s) {
            if (($s['kind'] ?? null) === 'user' && is_string($s['recipient'] ?? null)) {
                $ids['u:' . $s['recipient']] = true;
            }
        }
        return array_keys($ids);
    }

    /**
     * data.react of a stored data JSON with every key mapped by $pids (old
     * key → new key); a deleted account's key stays, other keys without a
     * mapping are dropped. Data without
     * reactions stays byte for byte.
     *
     * @param array<string, string> $pids
     */
    private static function rekeyReactions(mixed $data, array $pids): mixed {
        if (!is_string($data) || !str_contains($data, '"' . Reactions::FIELD . '"')) {
            return $data;
        }
        $map = json_decode($data, true);
        if (!is_array($map) || !is_array($map[Reactions::FIELD] ?? null)) {
            return $data;
        }
        $out = [];
        foreach ($map[Reactions::FIELD] as $key => $v) {
            if (preg_match(Reactions::GONE_RE, (string)$key) === 1) {
                $out[$key] = $v;
            } elseif (isset($pids[$key]) && !isset($out[$pids[$key]])) {
                $out[$pids[$key]] = $v;
            }
        }
        if ($out === []) {
            unset($map[Reactions::FIELD]);
        } else {
            $map[Reactions::FIELD] = $out;
        }
        return ItemStore::obj($map);
    }

    /** Copies the comments of a state onto board $new; returns how many. */
    private function copyComments(int $new, array $list): int {
        $map = [];
        $n = 0;
        foreach ([true, false] as $roots) {
            foreach ($list as $c) {
                if (!is_array($c) || !is_string($c['actorType'] ?? null) || !is_string($c['actorId'] ?? null) || !is_string($c['message'] ?? null)) {
                    continue;
                }
                $parent = (string)($c['parent'] ?? '0');
                if (($parent === '0' || $parent === '') !== $roots) {
                    continue;
                }
                if (!$roots && !isset($map[$parent])) {
                    continue;
                }
                $x = $this->comments->create($c['actorType'], $c['actorId'], CommentService::OBJECT_TYPE, (string)$new);
                $x->setVerb(CommentService::VERB);
                $x->setParentId($roots ? '0' : $map[$parent]);
                $x->setMessage($c['message'], Limits::COMMENT_MAX);
                $x->setCreationDateTime(new \DateTime('@' . (int)($c['at'] ?? 0)));
                if (is_array($c['knorke'] ?? null)) {
                    $x->setMetaData([CommentService::META_KEY => $c['knorke']]);
                }
                $this->comments->save($x);
                $map[(string)($c['id'] ?? '')] = $x->getId();
                $n++;
            }
        }
        return $n;
    }

    /**
     * The meta and the content of a state of the board.
     *
     * @return array{0: array, 1: array}
     * @throws HttpError 404 not_found
     */
    private function load(int $board, mixed $sid): array {
        $meta = $this->meta($board, $sid) ?? throw new HttpError(404, 'not_found');
        $folder = $this->folder($board, false) ?? throw new HttpError(404, 'not_found');
        try {
            $raw = $folder->getFile($meta['id'] . self::DATA)->getContent();
        } catch (NotFoundException) {
            throw new HttpError(404, 'not_found');
        }
        $state = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($state)) {
            throw new HttpError(404, 'not_found');
        }
        foreach ($this->pendingForgets() as $e) {
            if ($meta['at'] <= $e['at']) {
                $this->forgetInState($state, $board, $e['uid']);
            }
        }
        $state['items'] = $this->repairEnds($board, is_array($state['items'] ?? null) ? $state['items'] : []);
        return [$meta, $state];
    }

    /** The meta of state $sid of the board, or null (unknown, broken, not a sid). */
    private function meta(int $board, mixed $sid): ?array {
        if (!is_string($sid) || preg_match(self::SID_RE, $sid) !== 1) {
            return null;
        }
        $folder = $this->folder($board, false);
        if ($folder === null || !$folder->fileExists($sid . self::META)) {
            return null;
        }
        try {
            return self::validMeta($folder->getFile($sid . self::META)->getContent(), $sid);
        } catch (NotFoundException) {
            return null;
        }
    }

    /**
     * Every state meta of the board, newest first (equal times: higher id first).
     *
     * @return list<array<string, mixed>>
     */
    private function metas(int $board): array {
        $folder = $this->folder($board, false);
        if ($folder === null) {
            return [];
        }
        $out = [];
        foreach ($folder->getDirectoryListing() as $file) {
            $name = $file->getName();
            if (!str_ends_with($name, self::META)) {
                continue;
            }
            $sid = substr($name, 0, -strlen(self::META));
            if (preg_match(self::SID_RE, $sid) !== 1) {
                continue;
            }
            try {
                $m = self::validMeta($file->getContent(), $sid);
            } catch (NotFoundException) {
                continue;
            }
            if ($m !== null) {
                $out[] = $m;
            }
        }
        usort($out, static fn (array $a, array $b): int => [$b['at'], $b['id']] <=> [$a['at'], $a['id']]);
        return $out;
    }

    private static function validMeta(mixed $raw, string $sid): ?array {
        $m = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($m) || ($m['id'] ?? null) !== $sid || !is_int($m['at'] ?? null) || !in_array($m['kind'] ?? null, ['auto', 'named'], true)) {
            return null;
        }
        return [
            'id' => $sid, 'at' => $m['at'], 'kind' => $m['kind'], 'name' => is_string($m['name'] ?? null) ? $m['name'] : null,
            'by' => is_string($m['by'] ?? null) ? $m['by'] : null, 'rev' => (int)($m['rev'] ?? 0), 'metaRev' => (int)($m['metaRev'] ?? 0),
            'sketch' => is_array($m['sketch'] ?? null) ? array_values($m['sketch']) : [],
            'cause' => ($m['cause'] ?? null) === self::CAUSE_REVEAL ? self::CAUSE_REVEAL : null,
        ];
    }

    private function removeState(?ISimpleFolder $folder, string $sid): void {
        if ($folder === null) {
            return;
        }
        foreach ([self::DATA, self::META] as $ext) {
            try {
                $folder->getFile($sid . $ext)->delete();
            } catch (NotFoundException) {
            }
        }
    }

    private function folder(int $board, bool $create): ?ISimpleFolder {
        $name = self::FOLDER . $board;
        try {
            return $this->appData->getFolder($name);
        } catch (NotFoundException) {
            return $create ? $this->appData->newFolder($name) : null;
        }
    }

    private function newId(ISimpleFolder $folder): string {
        for ($i = 0; $i < 20; $i++) {
            $id = (string)($this->idSource !== null ? ($this->idSource)() : random_int(100000000000000, 999999999999999));
            if (!$folder->fileExists($id . self::META) && !$folder->fileExists($id . self::DATA)) {
                return $id;
            }
        }
        throw new \RuntimeException('Knorke: no free history id');
    }

    /** @throws HttpError 403 forbidden */
    public static function requireModerator(Principal $p): void {
        if ($p->isGuest || $p->uid === null || !$p->canModerate()) {
            throw new HttpError(403, 'forbidden');
        }
    }
}
