<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Support;

use OCA\Knorke\Db\BoardStore;
use OCA\Knorke\Db\ShareStore;
use OCA\Knorke\Db\VoteStore;
use OCA\Knorke\Service\HistoryStore;
use OCA\Knorke\Service\HistoryTrigger;
use OCA\Knorke\Service\Limits;
use OCA\Knorke\Service\Principal;
use OCA\Knorke\Service\Role;
use OCP\BackgroundJob\IJobList;
use OCP\Files\IAppData;
use OCP\Files\NotFoundException;
use OCP\Files\SimpleFS\ISimpleFile;
use OCP\Files\SimpleFS\ISimpleFolder;
use OCP\IAppConfig;
use OCP\ICacheFactory;
use OCP\IConfig;
use Psr\Log\LoggerInterface;

/**
 * Board history (factory job 287) on a REAL SQL engine (SqliteDb in memory:
 * BoardStore, SqlItemStore, VoteStore run their production SQL), the
 * comment store of FakeComments and an app data folder in memory ($files:
 * folder → name → content). BoardStore::createBoard needs the query
 * builder, so the harness's store creates boards by raw INSERT.
 */
final class HistoryHarness {
    public SqliteDb $sql;
    public BoardStore $boards;
    public SqlItemStore $items;
    public VoteStore $votes;
    public FakeComments $comments;
    public HistoryStore $history;
    /** @var array<string, array<string, string>> */
    public array $files = [];
    /** @var array<string, string> app config written by HistoryStore */
    public array $config = [];
    /** @var list<string> job classes queued by HistoryStore */
    public array $jobs = [];
    /** @var list<string> */
    public array $warnings = [];
    /** @var array<string, true> file names whose reading fails */
    public array $unreadable = [];
    public int $maxBoards = 500;
    public const SECRET = 'history-secret';
    private int $nextId = 100000000000001;

    public function __construct() {
        $this->sql = new SqliteDb();
        $db = $this->sql->connection();
        $sql = $this->sql;
        $this->boards = new class($db, $sql) extends BoardStore {
            public function __construct(\OCP\IDBConnection $db, private SqliteDb $sql) {
                parent::__construct($db);
            }

            public function createBoard(string $owner, string $title, int $nowMs): int {
                return $this->sql->addBoard($owner, $title);
            }
        };
        $this->items = new SqlItemStore($db);
        $this->votes = new VoteStore($db);
        $this->comments = new FakeComments();
        $app = Fake::of(IAppConfig::class, [
            'getAllValues' => fn (string $a, string $prefix = '', bool $f = false): array => array_filter($this->config, static fn (string $k): bool => str_starts_with($k, $prefix), ARRAY_FILTER_USE_KEY),
            'getValueString' => fn (string $a, string $key, string $default = '', ?bool $lazy = false): string => $this->config[$key] ?? $default,
            'setValueString' => function (string $a, string $key, string $value, bool $lazy = false, bool $sensitive = false): bool {
                $this->config[$key] = $value;
                return true;
            },
            'deleteKey' => function (string $a, string $key): void {
                unset($this->config[$key]);
            },
            'getValueInt' => fn (string $a, string $key, int $default = 0, ?bool $lazy = false): int => $key === 'max_boards_per_owner' ? $this->maxBoards : $default,
        ]);
        $this->history = new HistoryStore($this->appData(), $db, $this->boards, $this->items, $this->votes, $this->comments->manager(), new Limits($app),
            Fake::of(IConfig::class, ['getSystemValueString' => fn (string $k, string $d = ''): string => $k === 'secret' ? self::SECRET : $d]), new ShareStore($db), $app,
            Fake::of(IJobList::class, ['add' => function ($job, $arg = null): void {
                $this->jobs[] = $job;
            }]), Fake::of(LoggerInterface::class, ['warning' => function ($m, array $c = []): void {
                $this->warnings[] = (string)$m;
            }]));
        $this->history->idSource = fn (): int => $this->nextId++;
    }

    /** A HistoryTrigger without a local cache: every changed() adds the board to $queue. @param list<int> $queue */
    public static function trigger(array &$queue): HistoryTrigger {
        $jobs = Fake::of(IJobList::class, ['add' => function ($job, $arg = null) use (&$queue): void {
            $queue[] = $arg['board'];
        }]);
        return new HistoryTrigger(Fake::of(ICacheFactory::class), $jobs, Fake::of(LoggerInterface::class));
    }

    public static function owner(string $uid = 'alice'): Principal {
        return new Principal('u:' . $uid, Role::Owner, ucfirst($uid), substr(hash('sha256', 'pid|' . $uid), 0, 16), false, $uid, 'owner');
    }

    public static function member(string $uid, Role $role, bool $facilitator = false): Principal {
        return new Principal('u:' . $uid, $role, ucfirst($uid), substr(hash('sha256', 'pid|' . $uid), 0, 16), false, $uid, 'share', $facilitator);
    }

    public static function guest(): Principal {
        return new Principal('g:gAAAAAAAAAAA', Role::Edit, 'Gina', str_repeat('a', 16), true, null, 'guest');
    }

    /** An item row with text data and style (raw INSERT). */
    public function item(int $board, string $id, string $type = 'sticky', array $data = [], array $style = [], ?string $parent = null,
        string $by = 'u:alice', int $at = 0, ?string $group = null, bool $locked = false): void {
        $this->sql->addItem($board, $id, $type, $parent);
        $this->sql->all('UPDATE oc_knorke_items SET data = ?, style = ?, created_by = ?, created_at = ?, group_id = ?, locked = ?, locked_by = ?, locked_name = ?'
            . ' WHERE board_id = ? AND id = ?', [
                $data === [] ? '{}' : json_encode($data), $style === [] ? '{}' : json_encode($style), $by, $at, $group,
                $locked ? 1 : null, $locked ? 'u:bob' : null, $locked ? 'Bob' : null, $board, $id,
            ]);
    }

    public function setRev(int $board, int $rev): void {
        $this->sql->all('UPDATE oc_knorke_boards SET rev = ? WHERE id = ?', [$rev, $board]);
    }

    public function setMeta(int $board, array $meta): void {
        $this->sql->all('UPDATE oc_knorke_boards SET meta = ? WHERE id = ?', [json_encode($meta), $board]);
    }

    /** @return list<string> state files of a board */
    public function stateFiles(int $board): array {
        return array_keys($this->files[HistoryStore::FOLDER . $board] ?? []);
    }

    private function appData(): IAppData {
        return Fake::of(IAppData::class, [
            'getFolder' => function (string $name): ISimpleFolder {
                if (!isset($this->files[$name])) {
                    throw new NotFoundException($name);
                }
                return $this->folder($name);
            },
            'newFolder' => function (string $name): ISimpleFolder {
                $this->files[$name] ??= [];
                return $this->folder($name);
            },
            'getDirectoryListing' => fn (): array => array_map(fn (string $n): ISimpleFolder => $this->folder($n), array_keys($this->files)),
        ]);
    }

    private function folder(string $name): ISimpleFolder {
        return Fake::of(ISimpleFolder::class, [
            'getName' => fn (): string => $name,
            'getDirectoryListing' => fn (): array => array_map(fn (string $f): ISimpleFile => $this->file($name, $f), array_keys($this->files[$name] ?? [])),
            'fileExists' => fn (string $f): bool => isset($this->files[$name][$f]),
            'getFile' => function (string $f) use ($name): ISimpleFile {
                if (!isset($this->files[$name][$f])) {
                    throw new NotFoundException($f);
                }
                return $this->file($name, $f);
            },
            'newFile' => function (string $f, $content = null) use ($name): ISimpleFile {
                $this->files[$name][$f] = (string)$content;
                return $this->file($name, $f);
            },
            'delete' => function () use ($name): void {
                unset($this->files[$name]);
            },
        ]);
    }

    private function file(string $folder, string $name): ISimpleFile {
        return Fake::of(ISimpleFile::class, [
            'getName' => fn (): string => $name,
            'getContent' => function () use ($folder, $name): string {
                if (!isset($this->files[$folder][$name])) {
                    throw new NotFoundException($name);
                }
                if (isset($this->unreadable[$name])) {
                    throw new \RuntimeException('storage error');
                }
                return $this->files[$folder][$name];
            },
            'putContent' => function ($data) use ($folder, $name): void {
                $this->files[$folder][$name] = (string)$data;
            },
            'delete' => function () use ($folder, $name): void {
                unset($this->files[$folder][$name]);
            },
        ]);
    }
}
