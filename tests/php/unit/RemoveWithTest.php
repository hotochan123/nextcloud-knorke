<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\PrivateWriting;
use OCA\Knorke\Service\Role;
use OCA\Knorke\Tests\Support\SyncHarness as H;
use OCA\Knorke\Tests\Support\VoteHarness;
use PHPUnit\Framework\TestCase;

/**
 * Factory job 625: the remove of an item that goes with its chronology or
 * project plan (op key `with`) — a locked item goes along, the container's
 * own refusal counts for its content, and a revive brings the lock back.
 */
final class RemoveWithTest extends TestCase {
    private const CH = ['title' => 'C', 'ch' => ['start' => '2016', 'unit' => 'year', 'scale' => 'even']];
    private const LANES = ['l0000000a' => ['o' => 'i1', 'h' => 300]];
    private H $h;

    protected function setUp(): void {
        $this->h = new H();
        $this->h->store->addBoard(1, 10);
    }

    private static function id(int $n): string {
        return sprintf('01JA%022d', $n);
    }

    private static function with(string $id, mixed $with): array {
        return H::remove($id) + ['with' => $with];
    }

    private static function lock(string $id): array {
        return H::patch($id, ['lock' => ['by' => 'x']]);
    }

    /** A frame with this data, two shapes in it (the first locked by alice). */
    private function seed(array $data): array {
        [$f, $a, $b] = [self::id(1), self::id(2), self::id(3)];
        $res = $this->h->apply([H::put($f, H::frame(['data' => $data]), 'frame'), H::put($a, H::shape(['parent' => $f]), 'shape'),
            H::put($b, H::shape(['parent' => $f]), 'shape'), self::lock($a)])[1];
        $this->assertSame(['ok', 'ok', 'ok', 'ok'], $res);
        return [$f, $a, $b];
    }

    public function testALockedItemGoesWithItsChronologyOrPlanAndComesBackLocked(): void {
        $bob = H::user('bob', Role::Edit, 'share');
        foreach ([self::CH, ['title' => 'P', 'lanes' => self::LANES, 'tl' => ['start' => '2030-01-07', 'unit' => 'week', 'v' => 2]]] as $data) {
            $this->setUp();
            [$f, $a, $b] = $this->seed($data);
            $this->assertSame(['itemlocked'], $this->h->apply([H::remove($a)], $bob)[1], 'never alone');
            // the content first, in a request of its own, then the container
            $this->assertSame(['ok', 'ok'], $this->h->apply([self::with($a, $f), self::with($b, $f)], $bob)[1]);
            $this->assertSame(['ok'], $this->h->apply([H::remove($f)], $bob)[1]);
            foreach ([$f, $a, $b] as $id) {
                $this->assertNull($this->h->store->live(1, $id));
            }
            $puts = [H::put($f, H::frame(['data' => $data]), 'frame') + ['revive' => true], H::put($a, H::shape(['parent' => $f]), 'shape') + ['revive' => true],
                H::put($b, H::shape(['parent' => $f]), 'shape') + ['revive' => true]];
            $this->assertSame(['ok', 'ok', 'ok'], $this->h->apply($puts, $bob)[1]);
            $this->assertSame([1, 'u:alice', 'Alice'], $this->h->store->lockOf(1, $a), 'alice\'s lock again, not bob\'s');
            $this->assertSame([null, null, null], $this->h->store->lockOf(1, $b));
            $this->assertSame(['itemlocked'], $this->h->apply([H::patch($a, ['w' => 250])], $bob)[1]);
        }
    }

    public function testRemoveAndReviveInOneBatch(): void {
        [$f, $a] = $this->seed(self::CH);
        $back = H::put($a, H::shape(['parent' => $f]), 'shape') + ['revive' => true];
        $this->assertSame(['ok', 'ok'], $this->h->apply([self::with($a, $f), $back], H::user('bob', Role::Edit, 'share'))[1]);
        $this->assertSame([1, 'u:alice', 'Alice'], $this->h->store->lockOf(1, $a));
        // [unlock, remove with] leaves no lock behind
        $this->assertSame(['ok', 'ok'], $this->h->apply([H::patch($a, ['lock' => null]), self::with($a, $f)])[1]);
        $this->assertSame([null, null, null], $this->h->store->lockOf(1, $a));
        $this->assertSame(['ok'], $this->h->apply([$back])[1]);
        $this->assertSame([null, null, null], $this->h->store->lockOf(1, $a));
    }

    public function testWithNamesNothingThatAllowsIt(): void {
        // an ordinary frame and swimlanes keep their content: no way around a lock
        foreach ([['title' => 'F'], ['title' => 'L', 'lanes' => self::LANES]] as $data) {
            $this->setUp();
            [$f, $a, $b] = $this->seed($data);
            $this->assertSame(['itemlocked', 'ok'], $this->h->apply([self::with($a, $f), self::with($b, $f)])[1]);
        }
        $this->setUp();
        [$f, $a] = $this->seed(self::CH);
        $g = self::id(8);
        $out = self::id(9);
        $this->h->apply([H::put($g, H::frame(['data' => self::CH]), 'frame'), H::put($out, H::sticky()), self::lock($out)]);
        $this->assertSame(['itemlocked', 'itemlocked', 'itemlocked', 'itemlocked'],
            $this->h->apply([self::with($a, $g), self::with($out, $f), self::with($a, self::id(77)), self::with($a, $a)])[1], 'another chronology, an item on the board, an unknown id, itself');
        $this->assertSame(['bad', 'bad', 'bad'], $this->h->apply([self::with($a, 'x'), self::with($a, 7), self::with($a, [])])[1]);
        $this->assertSame(['ok', 'itemlocked'], $this->h->apply([H::remove($f), self::with($a, $f)])[1], 'the container is gone already');
    }

    public function testTheContentOfALockedContainerStays(): void {
        [$f, $a, $b] = $this->seed(self::CH);
        $this->h->apply([self::lock($f)]);
        foreach ([H::user(), H::user('bob', Role::Edit, 'share')] as $p) {
            $this->assertSame(['itemlocked', 'itemlocked', 'itemlocked'], $this->h->apply([self::with($a, $f), self::with($b, $f), H::remove($f)], $p)[1]);
        }
        $this->assertSame(['ok'], $this->h->apply([H::remove($b)])[1], 'on its own the free item goes as ever');
    }

    public function testTheFrameOfPrivateWritingKeepsItsContent(): void {
        [$f, , $b] = $this->seed(self::CH);
        $this->h->store->metaWrite(1, null, json_encode(PrivateWriting::startAfter([], $f, $this->h->now - 1000, 'Alice')));
        $this->assertSame(['denied', 'denied'], $this->h->apply([self::with($b, $f), H::remove($f)])[1]);
    }

    public function testALockedConnectorNeedsBothEndsInside(): void {
        [$f, $a, $b] = $this->seed(self::CH);
        [$n, $in, $half] = [self::id(5), self::id(6), self::id(7)];
        $this->h->apply([H::put($n, H::sticky()), H::put($in, H::connector(['item' => $a], ['item' => $b]), 'connector'),
            H::put($half, H::connector(['item' => $a], ['item' => $n]), 'connector'), self::lock($in), self::lock($half)]);
        $this->assertSame(['ok', 'itemlocked'], $this->h->apply([self::with($in, $f), self::with($half, $f)], H::user('bob', Role::Edit, 'share'))[1]);
    }

    /** The production SQL (SqliteDb): the kept lock in the tombstone, and back. */
    public function testOnSqlite(): void {
        $h = new VoteHarness();
        $b = $h->sql->addBoard('alice', 'B', 10);
        [$f, $x] = [VoteHarness::ulid(1), VoteHarness::ulid(2)];
        $owner = VoteHarness::user();
        $bob = VoteHarness::user('bob', Role::Edit);
        $send = static fn (array $ops, $p): array => $h->syncDecoded(['seq' => 1, 'ops' => $ops], $p, $b)['acks']['res'];
        $lock = static fn (): array => array_values($h->sql->all('SELECT deleted, locked, locked_by FROM *PREFIX*knorke_items WHERE board_id = ? AND id = ?', [$b, $x])[0]);
        $puts = [H::put($f, H::frame(['data' => self::CH]), 'frame'), H::put($x, H::shape(['parent' => $f]), 'shape')];
        $this->assertSame(['ok', 'ok', 'ok'], $send([...$puts, self::lock($x)], $owner));
        $this->assertSame([0, 1, 'u:alice'], $lock());
        $this->assertSame(['ok', 'ok'], $send([self::with($x, $f), H::remove($f)], $bob));
        $this->assertSame([1, 2, 'u:alice'], $lock());
        $this->assertSame(['ok', 'ok'], $send(array_map(static fn (array $o): array => $o + ['revive' => true], $puts), $bob));
        $this->assertSame([0, 1, 'u:alice'], $lock());
    }
}
