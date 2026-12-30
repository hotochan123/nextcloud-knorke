<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\BackgroundJob\HistoryForgetJob;
use OCA\Knorke\BackgroundJob\HistoryJob;
use OCA\Knorke\Exception\HttpError;
use OCA\Knorke\Service\Access;
use OCA\Knorke\Service\CommentService;
use OCA\Knorke\Service\HistoryStore;
use OCA\Knorke\Service\HistoryTrigger;
use OCA\Knorke\Service\Role;
use OCA\Knorke\Tests\Support\Fake;
use OCA\Knorke\Tests\Support\HistoryHarness;
use OCA\Knorke\Tests\Support\MemoryCache;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\IJobList;
use OCP\ICacheFactory;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Board history (factory job 287): rights, automatic states, keeping rules,
 * named states, private writing and restore as copy.
 */
final class HistoryStoreTest extends TestCase {
    private const NOW = 1_762_000_000_000;
    private const H = 3600 * 1000;

    private HistoryHarness $h;
    private int $board;

    protected function setUp(): void {
        $this->h = new HistoryHarness();
        $this->board = $this->h->sql->addBoard('alice', 'Retro', 5);
        $this->h->item($this->board, '01JVFRAME0000000000000000F', 'frame', ['title' => 'Ideas'], [], null);
        $this->h->item($this->board, '01JV0000000000000000000001', 'sticky', ['text' => 'One', 'react' => ['p' . str_repeat('b', 16) => ['e' => '1f44d', 'n' => 'Bob']]],
            ['fill' => '#ffee88'], '01JVFRAME0000000000000000F', 'u:bob', 10, '01JVGROUP000000000000000GG', true);
    }

    private function expectError(int $status, string $code, callable $fn): void {
        try {
            $fn();
            $this->fail('expected ' . $status . ' ' . $code);
        } catch (HttpError $e) {
            $this->assertSame([$status, $code], [$e->status, $e->error]);
        }
    }

    // AK1
    public function testOnlyOwnerAndFacilitatorMayUseTheHistory(): void {
        $s = $this->h->history->createNamed(HistoryHarness::owner(), $this->board, 'after workshop', self::NOW);
        $fac = HistoryHarness::member('carol', Role::Edit, true);
        $this->assertCount(1, $this->h->history->listFor($fac, $this->board));
        foreach ([HistoryHarness::member('dan', Role::Edit), HistoryHarness::member('eve', Role::Vote), HistoryHarness::member('fay', Role::View), HistoryHarness::guest()] as $p) {
            $this->expectError(403, 'forbidden', fn () => $this->h->history->listFor($p, $this->board));
            $this->expectError(403, 'forbidden', fn () => $this->h->history->createNamed($p, $this->board, 'x', self::NOW));
            $this->expectError(403, 'forbidden', fn () => $this->h->history->showJson($p, $this->board, $s['id'], 'ep', self::NOW));
            $this->expectError(403, 'forbidden', fn () => $this->h->history->deleteNamed($p, $this->board, $s['id']));
            $this->expectError(403, 'forbidden', fn () => $this->h->history->restore($p, $this->board, $s['id'], 'Copy', self::NOW));
        }
        // a state of another board, a path, a broken id: 404
        $other = $this->h->sql->addBoard('alice', 'Other');
        $this->expectError(404, 'not_found', fn () => $this->h->history->showJson(HistoryHarness::owner(), $other, $s['id'], 'ep', self::NOW));
        $this->expectError(404, 'not_found', fn () => $this->h->history->restore(HistoryHarness::owner(), $other, $s['id'], 'Copy', self::NOW));
        foreach (['../../x', '012345678901234', '1234', null, 7] as $bad) {
            $this->expectError(404, 'not_found', fn () => $this->h->history->showJson(HistoryHarness::owner(), $this->board, $bad, 'ep', self::NOW));
        }
    }

    // AK2
    public function testAutomaticStatesOnlyAfterAChangeAndNotWithin55Minutes(): void {
        $h = $this->h->history;
        $this->assertTrue($h->autoCapture($this->board, self::NOW));
        $this->assertFalse($h->autoCapture($this->board, self::NOW + 2 * self::H), 'no change: no state');
        $this->h->setRev($this->board, 6);
        $this->assertFalse($h->autoCapture($this->board, self::NOW + 54 * 60 * 1000), 'changed, but within 55 min');
        $this->assertTrue($h->autoCapture($this->board, self::NOW + self::H));
        $this->assertFalse($h->autoCapture(999, self::NOW), 'no board');
        $this->assertCount(2, $h->listFor(HistoryHarness::owner(), $this->board));
    }

    /** The job looks again until a state holds the last change, then it ends. */
    public function testTheEndOfASessionLandsInAState(): void {
        $now = self::NOW;
        $queued = [];
        $jobs = Fake::of(IJobList::class, ['scheduleAfter' => function (string $job, int $at, $arg = null) use (&$queued): void {
            $queued[] = [$job, $at * 1000, $arg];
        }]);
        $time = Fake::of(ITimeFactory::class, ['getTime' => function () use (&$now): int {
            return intdiv($now, 1000);
        }]);
        $run = function () use (&$now, &$queued, $jobs, $time): ?int {
            $queued = [];
            $job = new HistoryJob($time, $this->h->history, Fake::of(LoggerInterface::class), $jobs);
            (new \ReflectionMethod($job, 'run'))->invoke($job, ['board' => $this->board]);
            $this->assertLessThanOrEqual(1, count($queued));
            if ($queued === []) {
                return null;
            }
            $this->assertSame([HistoryJob::class, ['board' => $this->board]], [$queued[0][0], $queued[0][2]]);
            return $queued[0][1];
        };
        $states = fn (): int => count($this->h->history->listFor(HistoryHarness::owner(), $this->board));

        // the first change is saved; the next one 20 minutes later queues nothing by itself
        $next = $run();
        $this->assertSame([1, self::NOW + HistoryStore::AUTO_GAP_MS], [$states(), $next]);
        $this->assertGreaterThan(HistoryTrigger::TTL * 1000, HistoryStore::AUTO_GAP_MS, 'the mark is gone before the last look');
        $this->h->setRev($this->board, 6);
        // asked too early (a server without a local cache): the same time again
        $now += 20 * 60 * 1000;
        $this->assertSame($next, $run());
        $this->assertSame(1, $states());
        $now = $next;
        $next = $run();
        $this->assertSame(2, $states(), 'the later change is in a state');
        // an hour without a change ends it
        $now = $next;
        $this->assertNull($run());
        $this->assertSame(2, $states());

        // a reveal state that already holds the change does not end it early
        $this->h->setRev($this->board, 7);
        $this->assertTrue($this->h->history->revealCapture($this->board, $now));
        $this->assertSame($now + HistoryStore::AUTO_GAP_MS, $run());
        // a deleted board ends it
        $this->h->sql->all('DELETE FROM oc_knorke_boards WHERE id = ?', [$this->board]);
        $this->assertNull($run());
    }

    public function testTriggerQueuesTheJobOncePerHour(): void {
        $adds = [];
        $jobs = Fake::of(IJobList::class, ['add' => function ($job, $arg = null) use (&$adds): void {
            $adds[] = [$job, $arg];
        }]);
        $mem = new MemoryCache();
        $local = Fake::of(ICacheFactory::class, [
            'isLocalCacheAvailable' => fn (): bool => true,
            'createLocal' => fn ($prefix = '') => $mem->memcache(),
        ]);
        $t = new HistoryTrigger($local, $jobs, Fake::of(LoggerInterface::class));
        for ($i = 0; $i < 100; $i++) {
            $t->changed(7);
        }
        $t->changed(8);
        $this->assertSame([[HistoryJob::class, ['board' => 7]], [HistoryJob::class, ['board' => 8]]], $adds);
        // without a local memory cache every write asks the job list (IJobList::add adds an equal job once)
        $adds = [];
        $none = new HistoryTrigger(Fake::of(ICacheFactory::class), $jobs, Fake::of(LoggerInterface::class));
        $none->changed(7);
        $none->changed(7);
        $this->assertCount(2, $adds);
    }

    // AK3
    public function testKeepingRules(): void {
        $h = $this->h->history;
        $day = 24 * self::H;
        $start = self::NOW - 40 * $day;
        // hourly states over 40 days (rev changes every time)
        for ($t = $start, $rev = 10; $t <= self::NOW; $t += self::H, $rev++) {
            $this->h->setRev($this->board, $rev);
            $h->capture($this->board, 'auto', null, null, $t);
        }
        $h->capture($this->board, 'named', 'old', 'alice', $start);
        $h->prune($this->board, self::NOW);
        $list = $h->listFor(HistoryHarness::owner(), $this->board);
        $auto = array_values(array_filter($list, static fn (array $s): bool => $s['kind'] === 'auto'));
        $young = array_filter($auto, static fn (array $s): bool => self::NOW - $s['at'] < $day);
        $this->assertCount(24, $young, 'every state of the last 24 h');
        $old = array_values(array_filter($auto, static fn (array $s): bool => self::NOW - $s['at'] >= $day));
        $days = array_map(static fn (array $s): string => gmdate('Y-m-d', intdiv($s['at'], 1000)), $old);
        $this->assertSame(array_values(array_unique($days)), $days, 'one per day');
        foreach ($old as $s) {
            $this->assertLessThan(30 * $day, self::NOW - $s['at']);
        }
        $this->assertGreaterThanOrEqual(29, count($old));
        $this->assertCount(1, array_filter($list, static fn (array $s): bool => $s['kind'] === 'named'), 'named states stay');
        // the folder of a deleted board goes with the daily clean-up
        $this->h->sql->all('DELETE FROM oc_knorke_boards WHERE id = ?', [$this->board]);
        $h->pruneAll(self::NOW);
        $this->assertSame([], $this->h->stateFiles($this->board));
        $this->assertArrayNotHasKey(HistoryStore::FOLDER . $this->board, $this->h->files);
    }

    // AK4
    public function testNamedStates(): void {
        $h = $this->h->history;
        $o = HistoryHarness::owner();
        $this->expectError(400, 'bad_name', fn () => $h->createNamed($o, $this->board, '  ', self::NOW));
        $this->expectError(400, 'bad_name', fn () => $h->createNamed($o, $this->board, str_repeat('x', 101), self::NOW));
        $this->expectError(400, 'bad_name', fn () => $h->createNamed($o, $this->board, "a\u{0007}b", self::NOW));
        for ($i = 1; $i <= 20; $i++) {
            $h->createNamed($o, $this->board, 'state ' . $i, self::NOW + $i);
        }
        $this->expectError(409, 'history_full', fn () => $h->createNamed($o, $this->board, 'one more', self::NOW + 99));
        $list = $h->listFor($o, $this->board);
        $this->assertSame('state 20', $list[0]['name'], 'newest first');
        $h->deleteNamed($o, $this->board, $list[0]['id']);
        $this->assertCount(19, $h->listFor($o, $this->board));
        $h->autoCapture($this->board, self::NOW);
        $auto = array_values(array_filter($h->listFor($o, $this->board), static fn (array $s): bool => $s['kind'] === 'auto'))[0];
        $this->expectError(409, 'history_auto', fn () => $h->deleteNamed($o, $this->board, $auto['id']));
        $this->expectError(404, 'not_found', fn () => $h->deleteNamed($o, $this->board, '999999999999999'));
    }

    // AK5
    public function testNotesHiddenByPrivateWritingNeverLandInAState(): void {
        $this->h->setMeta($this->board, ['private' => ['scope' => 'board', 'at' => 100, 'by' => 'Alice', 'seq' => 1]]);
        $this->h->item($this->board, '01JV0000000000000000000002', 'sticky', ['text' => 'SECRET'], [], null, 'u:bob', 200);
        $s = $this->h->history->createNamed(HistoryHarness::owner(), $this->board, 'during', self::NOW);
        $json = $this->h->history->showJson(HistoryHarness::owner(), $this->board, $s['id'], 'ep', self::NOW);
        $this->assertStringNotContainsString('SECRET', $json);
        $this->assertStringNotContainsString('01JV0000000000000000000002', $json);
        $this->assertStringNotContainsString('created_by', $json);
        $this->assertStringNotContainsString('u:bob', $json);
        $this->assertStringContainsString('01JV0000000000000000000001', $json, 'the note from before private writing stays');
        $raw = $this->h->files[HistoryStore::FOLDER . $this->board][$s['id'] . '.state.json'];
        $this->assertStringNotContainsString('SECRET', $raw);
        $this->assertStringNotContainsString('private', $raw, 'meta.private is not kept');
        $new = $this->h->history->restore(HistoryHarness::owner(), $this->board, $s['id'], 'Copy', self::NOW);
        $this->assertSame(0, (int)$this->h->sql->one('SELECT COUNT(*) FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$new, '01JV0000000000000000000002']));
    }

    /** A connector end at a note private writing keeps out is a free point, as after deleting the note. */
    public function testConnectorsToHiddenNotesEndFree(): void {
        [$note, $inner, $shape, $con, $kept] = ['01JV0000000000000000000002', '01JVFRAME0000000000000001F', '01JV0000000000000000000003', '01JV0000000000000000000004', '01JV0000000000000000000005'];
        $this->h->item($this->board, $inner, 'frame', [], [], '01JVFRAME0000000000000000F');
        $this->h->item($this->board, $note, 'sticky', ['text' => 'SECRET'], [], $inner, 'u:bob', 200);
        $this->h->item($this->board, $shape, 'shape');
        $this->h->item($this->board, $con, 'connector', ['start' => ['item' => $shape], 'end' => ['item' => $note, 'ax' => 1, 'ay' => 0.5], 'route' => new \stdClass()]);
        $this->h->item($this->board, $kept, 'connector', ['start' => ['item' => $shape], 'end' => ['item' => '01JV0000000000000000000001']]);
        $this->h->sql->all('UPDATE oc_knorke_items SET x = 100, y = 10 WHERE id = ?', ['01JVFRAME0000000000000000F']);
        $this->h->sql->all('UPDATE oc_knorke_items SET x = 20, y = 5 WHERE id IN (?, ?)', [$inner, $note]);
        foreach ([$con => $note, $kept => '01JV0000000000000000000001'] as $id => $end) {
            $this->h->sql->all('UPDATE oc_knorke_items SET start_item = ?, end_item = ? WHERE id = ?', [$shape, $end, $id]);
        }
        $data = fn (int $board, string $id): mixed => $this->h->sql->one('SELECT data FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$board, $id]);
        $o = HistoryHarness::owner();
        $free = '{"start":{"item":"' . $shape . '"},"end":{"x":340.0,"y":120.0},"route":{}}';

        // a state from before: the note is missing, the end still names it
        $old = $this->h->history->createNamed($o, $this->board, 'old', self::NOW);
        $file = &$this->h->files[HistoryStore::FOLDER . $this->board][$old['id'] . '.state.json'];
        $state = json_decode($file, true);
        $state['items'] = array_values(array_filter($state['items'], static fn (array $r): bool => $r['id'] !== $note));
        $file = json_encode($state);

        $this->h->setMeta($this->board, ['private' => ['scope' => 'frame', 'frame' => '01JVFRAME0000000000000000F', 'at' => 100, 'by' => 'Alice', 'seq' => 1]]);
        $new = $this->h->history->createNamed($o, $this->board, 'new', self::NOW);
        foreach (['old' => $old, 'new' => $new] as $what => $s) {
            $copy = $this->h->history->restore($o, $this->board, $s['id'], 'Copy', self::NOW);
            $this->assertSame($free, $data($copy, $con), $what);
            $row = $this->h->sql->all('SELECT start_item, end_item FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$copy, $con])[0];
            $this->assertSame(['start_item' => $shape, 'end_item' => null], $row, $what);
            $this->assertSame($data($this->board, $kept), $data($copy, $kept), 'an end at a kept note stays');
            $this->assertStringNotContainsString($note, $this->h->history->showJson($o, $this->board, $s['id'], 'ep', self::NOW), $what);
        }
        // the board no longer knows the note: the connector of the old state is left out
        $this->h->sql->all('DELETE FROM oc_knorke_items WHERE id = ?', [$note]);
        $copy = $this->h->history->restore($o, $this->board, $old['id'], 'Copy', self::NOW);
        $this->assertNull($data($copy, $con));
        $this->assertNotNull($data($copy, $kept));
    }

    public function testShowIsASnapshotWithRoleViewAndNoLocks(): void {
        $s = $this->h->history->createNamed(HistoryHarness::owner(), $this->board, 'x', self::NOW);
        $snap = json_decode($this->h->history->showJson(HistoryHarness::owner(), $this->board, $s['id'], 'ep', self::NOW), true);
        $this->assertSame(2, $snap['proto']);
        $this->assertSame('view', $snap['board']['role']);
        $this->assertSame('view', $snap['me']['role']);
        $this->assertFalse($snap['me']['mod']);
        $this->assertSame('Retro', $snap['board']['title']);
        $this->assertSame($s['id'], $snap['state']['id']);
        $this->assertCount(2, $snap['items']);
        foreach ($snap['items'] as $it) {
            $this->assertNull($it['lock']);
        }
    }

    // AK6
    public function testRestoreAsCopy(): void {
        $o = HistoryHarness::owner();
        $this->h->setMeta($this->board, [
            'tags' => [['id' => 't1', 'name' => 'Idea', 'color' => '#ff0000']],
            'timer' => ['endsAt' => 5], 'summon' => ['by' => 'x'],
            'vote' => ['sid' => 1, 'state' => 'closed', 'ranking' => [['id' => '01JV0000000000000000000001', 'n' => 3]], 'total' => 3],
        ]);
        $this->h->sql->all("INSERT INTO oc_knorke_vote_sessions (board_id, state, config, voters, results, started_by, started_at, closed_at) VALUES (?, 'closed', '{\"per\":5}', 2, '{\"01JV0000000000000000000001\":3}', 'u:alice', 1, 2)", [$this->board]);
        $cm = $this->h->comments->manager();
        $root = $cm->create(CommentService::GUEST_ACTOR, 'gAAAAAAAAAAA', CommentService::OBJECT_TYPE, (string)$this->board);
        $root->setVerb('comment');
        $root->setParentId('0');
        $root->setMessage('Root by guest');
        $root->setCreationDateTime(new \DateTime('@1700000000'));
        $root->setMetaData(['knorke' => ['name' => 'Gina', 'resolved' => true, 'item' => '01JV0000000000000000000001', 'x' => 1, 'y' => 2]]);
        $cm->save($root);
        $reply = $cm->create(CommentService::USER_ACTOR, 'bob', CommentService::OBJECT_TYPE, (string)$this->board);
        $reply->setVerb('comment');
        $reply->setParentId($root->getId());
        $reply->setMessage('Reply by bob');
        $reply->setCreationDateTime(new \DateTime('@1700000100'));
        $cm->save($reply);
        $s = $this->h->history->createNamed($o, $this->board, 'x', self::NOW);
        $revBefore = (int)$this->h->sql->one('SELECT rev FROM oc_knorke_boards WHERE id = ?', [$this->board]);
        $commentsBefore = count($this->h->comments->rows);
        $fac = HistoryHarness::member('carol', Role::Edit, true);

        $new = $this->h->history->restore($fac, $this->board, $s['id'], 'Retro (state 02.11. 14:00)', self::NOW);

        $b = $this->h->sql->all('SELECT * FROM oc_knorke_boards WHERE id = ?', [$new])[0];
        $this->assertSame(['carol', 'Retro (state 02.11. 14:00)', 2], [$b['owner'], $b['title'], (int)$b['item_count']]);
        $this->assertSame(0, (int)$this->h->sql->one('SELECT COUNT(*) FROM oc_knorke_shares WHERE board_id = ?', [$new]));
        $this->assertSame(0, (int)$this->h->sql->one('SELECT COUNT(*) FROM oc_knorke_links WHERE board_id = ?', [$new]));
        $note = $this->h->sql->all('SELECT * FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$new, '01JV0000000000000000000001'])[0];
        $this->assertSame(['01JVFRAME0000000000000000F', '01JVGROUP000000000000000GG', 'u:bob', 10], [$note['parent_id'], $note['group_id'], $note['created_by'], (int)$note['created_at']]);
        $this->assertNull($note['locked']);
        $this->assertNull($note['locked_by']);
        $this->assertStringNotContainsString('1f44d', (string)$note['data'], 'a reaction of nobody known on the board is dropped (see testRestoredReactions…)');
        $this->assertSame((int)$b['item_bytes'], strlen((string)$note['data']) + strlen((string)$note['style']) + strlen('{"title":"Ideas"}') + 2);
        $meta = json_decode((string)$b['meta'], true);
        $this->assertSame('Idea', $meta['tags'][0]['name']);
        $this->assertArrayNotHasKey('timer', $meta);
        $this->assertArrayNotHasKey('summon', $meta);
        $this->assertSame(2, $meta['comments']);
        $sid = $meta['vote']['sid'];
        $this->assertNotSame(1, $sid);
        $vs = $this->h->sql->all('SELECT * FROM oc_knorke_vote_sessions WHERE id = ?', [$sid])[0];
        $this->assertSame([$new, 'closed', '{"01JV0000000000000000000001":3}', 2], [(int)$vs['board_id'], $vs['state'], $vs['results'], (int)$vs['voters']]);
        // comments with author, time and state
        $copies = array_values(array_filter($this->h->comments->rows, static fn ($c): bool => $c->getObjectId() === (string)$new));
        $this->assertCount(2, $copies);
        $this->assertSame(2 * $commentsBefore, count($this->h->comments->rows));
        [$r, $p] = $copies[0]->getParentId() === '0' ? $copies : [$copies[1], $copies[0]];
        $this->assertSame([CommentService::GUEST_ACTOR, 'gAAAAAAAAAAA', 'Root by guest', 1700000000], [$r->getActorType(), $r->getActorId(), $r->getMessage(), $r->getCreationDateTime()->getTimestamp()]);
        $this->assertTrue($r->getMetaData()['knorke']['resolved']);
        $this->assertSame([$r->getId(), 'bob', 1700000100], [$p->getParentId(), $p->getActorId(), $p->getCreationDateTime()->getTimestamp()]);
        // the running board stays as it was
        $this->assertSame($revBefore, (int)$this->h->sql->one('SELECT rev FROM oc_knorke_boards WHERE id = ?', [$this->board]));
        $this->assertSame(2, (int)$this->h->sql->one('SELECT COUNT(*) FROM oc_knorke_items WHERE board_id = ?', [$this->board]));
    }

    /** A state with a comment by dora, a mention of dora and a reaction of dora. */
    private function boardWithDora(string $title): array {
        $board = $this->h->sql->addBoard('alice', $title, 5);
        $key = 'p' . Access::derivePid(HistoryHarness::SECRET, $board, 'u:dora');
        $this->h->item($board, '01JV0000000000000000000001', 'sticky', ['text' => 'One', 'react' => [$key => ['e' => '1f44d', 'n' => 'Dora']]], [], null, 'u:dora');
        $cm = $this->h->comments->manager();
        foreach ([['dora', 'By Dora', []], ['bob', 'Hi @"dora"', ['dora']]] as [$who, $text, $mentions]) {
            $c = $cm->create('users', $who, CommentService::OBJECT_TYPE, (string)$board);
            $c->setVerb('comment');
            $c->setParentId('0');
            $c->setMessage($text);
            $c->setCreationDateTime(new \DateTime('@1700000000'));
            $c->setMetaData(['knorke' => ['name' => null, 'mentions' => $mentions]]);
            $cm->save($c);
        }
        return [$board, $this->h->history->createNamed(HistoryHarness::owner(), $board, 'before', self::NOW)['id']];
    }

    private function assertNoDoraInTheCopy(int $board, string $sid): void {
        $new = $this->h->history->restore(HistoryHarness::owner(), $board, $sid, 'Copy', self::NOW);
        $copies = array_values(array_filter($this->h->comments->rows, static fn ($c): bool => $c->getObjectId() === (string)$new));
        $this->assertSame([['deleted_users', 'deleted_users', 'By Dora'], ['users', 'bob', 'Hi @"deleted_users"']],
            array_map(static fn ($c): array => [$c->getActorType(), $c->getActorId(), $c->getMessage()], $copies));
        $this->assertSame([], $copies[1]->getMetaData()['knorke']['mentions']);
        $react = json_decode((string)$this->h->sql->one('SELECT data FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$new, '01JV0000000000000000000001']), true)['react'];
        $this->assertCount(1, $react, 'the count stays');
        $this->assertMatchesRegularExpression('/^p00000000/', (string)array_key_first($react));
        $this->assertSame('Deleted user', reset($react)['n']);
    }

    /** States from before an account was deleted never give its comments to a later account of that name. */
    public function testADeletedAccountLeavesTheStates(): void {
        $h = $this->h->history;
        [$a, $sa] = $this->boardWithDora('A');
        [$b, $sb] = $this->boardWithDora('B');
        $raw = fn (int $board, string $sid): string => $this->h->files[HistoryStore::FOLDER . $board][$sid . '.state.json'];
        $h->forgetAccount('dora', self::NOW + 10);
        $this->assertSame([HistoryForgetJob::class], $this->h->jobs);
        $this->assertStringContainsString('"dora"', $raw($a, $sa), 'the deletion itself touches no file');
        $this->assertNoDoraInTheCopy($a, $sa);

        // the job goes on where its time ran out
        $calls = 0;
        $this->assertTrue($h->forgetPending(function () use (&$calls): bool {
            return ++$calls <= 1;
        }));
        $this->assertStringNotContainsString('"dora"', $raw($a, $sa));
        $this->assertStringContainsString('"dora"', $raw($b, $sb));
        // a file that cannot be read does not stop the job and is tried again
        $this->h->unreadable = [$sb . '.state.json' => true];
        $this->assertFalse($h->forgetPending(fn (): bool => true));
        $this->assertCount(1, $this->h->warnings);
        $this->assertCount(1, $this->h->config);
        $this->h->unreadable = [];
        $this->h->jobs = [];
        $h->resumeForget();
        $this->assertSame([HistoryForgetJob::class], $this->h->jobs);
        // a new account of that name comments: its state stays as it is
        $later = $h->createNamed(HistoryHarness::owner(), $a, 'after', self::NOW + 20)['id'];
        $this->assertFalse($h->forgetPending(fn (): bool => true));
        $this->assertStringNotContainsString('"dora"', $raw($b, $sb));
        $this->assertStringContainsString('"dora"', $raw($a, $later));
        $this->assertSame([], $this->h->config, 'nothing left to do');
        $this->assertNoDoraInTheCopy($b, $sb);
        $this->h->jobs = [];
        $h->resumeForget();
        $this->assertSame([], $this->h->jobs);
    }

    public function testRestoreWithoutAClosedVoteAndAtTheBoardLimit(): void {
        $o = HistoryHarness::owner();
        $this->h->setMeta($this->board, ['vote' => ['sid' => 3, 'state' => 'open']]);
        $s = $this->h->history->createNamed($o, $this->board, 'x', self::NOW);
        $new = $this->h->history->restore($o, $this->board, $s['id'], 'Copy', self::NOW);
        $this->assertNull($this->h->sql->one('SELECT meta FROM oc_knorke_boards WHERE id = ?', [$new]), 'a running vote does not come along');
        $this->expectError(400, 'title_required', fn () => $this->h->history->restore($o, $this->board, $s['id'], ' ', self::NOW));
        $this->h->maxBoards = 2;
        $this->expectError(429, 'rate_limited', fn () => $this->h->history->restore($o, $this->board, $s['id'], 'Copy', self::NOW));
    }

    public function testRestoredReactionsBelongToTheSamePeopleOnTheNewBoard(): void {
        $pid = static fn (int $b, string $who): string => 'p' . Access::derivePid(HistoryHarness::SECRET, $b, $who);
        $this->h->sql->all("INSERT INTO oc_knorke_shares (board_id, kind, recipient, role, created_by, created_at) VALUES (?, 'user', 'carol', 'vote', 'alice', 0)", [$this->board]);
        $this->h->item($this->board, '01JV0000000000000000000009', 'sticky', ['text' => 'R', 'react' => [
            $pid($this->board, 'u:bob') => ['e' => '1f44d', 'n' => 'Bob'],
            $pid($this->board, 'u:carol') => ['e' => '2764-fe0f', 'n' => 'Carol'],
            $pid($this->board, 'u:alice') => ['e' => '1f389', 'n' => 'Alice'],
            'p' . str_repeat('c', 16) => ['e' => '1f600', 'n' => 'Stranger'],
            'p00000000deadbeef' => ['e' => '1f602', 'n' => 'Deleted user'],
        ]], [], null, 'u:bob');
        $s = $this->h->history->createNamed(HistoryHarness::owner(), $this->board, 'x', self::NOW);
        $new = $this->h->history->restore(HistoryHarness::owner(), $this->board, $s['id'], 'Copy', self::NOW);
        $data = json_decode((string)$this->h->sql->one('SELECT data FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$new, '01JV0000000000000000000009']), true);
        $this->assertSame([
            $pid($new, 'u:bob') => ['e' => '1f44d', 'n' => 'Bob'],
            $pid($new, 'u:carol') => ['e' => '2764-fe0f', 'n' => 'Carol'],
            $pid($new, 'u:alice') => ['e' => '1f389', 'n' => 'Alice'],
            'p00000000deadbeef' => ['e' => '1f602', 'n' => 'Deleted user'],
        ], $data['react'], 'author, direct share, restorer and a deleted account keep their reaction; an unknown key is dropped');
        $this->assertSame('R', $data['text']);
        // the note of setUp had only an unknown key: data.react is gone, the rest stays
        $one = json_decode((string)$this->h->sql->one('SELECT data FROM oc_knorke_items WHERE board_id = ? AND id = ?', [$new, '01JV0000000000000000000001']), true);
        $this->assertSame(['text' => 'One'], $one);
        $bytes = 0;
        foreach ($this->h->sql->all('SELECT data, style FROM oc_knorke_items WHERE board_id = ?', [$new]) as $r) {
            $bytes += strlen((string)$r['data']) + strlen((string)$r['style']);
        }
        $this->assertSame($bytes, (int)$this->h->sql->one('SELECT item_bytes FROM oc_knorke_boards WHERE id = ?', [$new]), 'item_bytes counts the rewritten data');
    }
}
