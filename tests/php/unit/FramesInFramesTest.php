<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\AccessResult;
use OCA\Knorke\Service\PrivateWriting;
use OCA\Knorke\Service\Role;
use OCA\Knorke\Tests\Support\SyncHarness as H;
use PHPUnit\Framework\TestCase;

/**
 * Frames in frames (factory job 290) on the write path: the parent rule of a
 * frame (a plain frame yes, one with lanes no, no cycle, at most
 * MAX_ANCESTORS), the release of the children of a removed frame to the next
 * frame outside, the anchor of a connector end over the whole chain, a
 * locked inner frame, and private writing in a frame covering the frames
 * inside it.
 */
final class FramesInFramesTest extends TestCase {
    private H $h;

    protected function setUp(): void {
        $this->h = new H();
        $this->h->store->addBoard(1, 10);
    }

    private static function id(int $n): string {
        return sprintf('01JA%022d', $n);
    }

    private static function lanes(): array {
        return H::frame(['data' => ['title' => 'L', 'lanes' => ['l0000000a' => ['o' => 'i1', 'h' => 300], 'l0000000b' => ['o' => 'i2', 'h' => 300]]]]);
    }

    /** @return array<string, array> items of a decoded answer by id */
    private static function byId(array $answer): array {
        $out = [];
        foreach ($answer['items'] ?? [] as $it) {
            $out[$it['id']] = $it;
        }
        return $out;
    }

    public function testParentRuleOfAFrame(): void {
        [$f1, $f2, $f3, $l] = [self::id(1), self::id(2), self::id(3), self::id(4)];
        $this->assertSame(['ok', 'ok', 'ok', 'ok'], $this->h->apply([H::put($f1, H::frame(), 'frame'), H::put($f2, H::frame(), 'frame'),
            H::put($f3, H::frame(), 'frame'), H::put($l, self::lanes(), 'frame')])[1]);
        $this->assertSame(['ok'], $this->h->apply([H::patch($f2, ['x' => 10, 'y' => 10, 'parent' => $f1])])[1], 'a frame in a plain frame');
        $this->assertSame($f1, $this->h->store->live(1, $f2)['parent']);
        $this->assertSame(['bad'], $this->h->apply([H::patch($f3, ['x' => 0, 'y' => 0, 'parent' => $l])])[1], 'never in a frame with lanes');
        $this->assertSame(['ok'], $this->h->apply([H::patch($l, ['x' => 0, 'y' => 0, 'parent' => $f1])])[1], 'a swimlane frame in a plain frame');
        $this->assertSame(['bad'], $this->h->apply([H::patch($f1, ['x' => 0, 'y' => 0, 'parent' => $f2])])[1], 'cycle of two');
        // f3 in f2 in f1: the rule walks the stored chain above f3 (f2 is not in the batch)
        $this->assertSame(['ok'], $this->h->apply([H::patch($f3, ['x' => 0, 'y' => 0, 'parent' => $f2])])[1]);
        $this->assertSame(['bad'], $this->h->apply([H::patch($f1, ['x' => 0, 'y' => 0, 'parent' => $f3])])[1], 'cycle of three');
        $this->assertNull($this->h->store->live(1, $f1)['parent']);
    }

    public function testDepthLimit(): void {
        $ids = [];
        for ($i = 0; $i <= 10; $i++) {
            $ids[$i] = self::id(20 + $i);
            $this->assertSame(['ok'], $this->h->apply([H::put($ids[$i], H::frame(), 'frame')])[1]);
        }
        for ($i = 1; $i <= 8; $i++) {
            $this->assertSame(['ok'], $this->h->apply([H::patch($ids[$i], ['x' => 0, 'y' => 0, 'parent' => $ids[$i - 1]])])[1], 'level ' . $i);
        }
        // ids[8] has 8 ancestors (MAX_ANCESTORS): nothing gets a ninth, neither a frame nor a note
        $this->assertSame(['bad'], $this->h->apply([H::patch($ids[9], ['x' => 0, 'y' => 0, 'parent' => $ids[8]])])[1]);
        $this->assertSame(['bad'], $this->h->apply([H::put(self::id(40), H::sticky(['parent' => $ids[8]]))])[1]);
        $this->assertSame(['ok'], $this->h->apply([H::put(self::id(41), H::sticky(['parent' => $ids[7]]))])[1], 'a note with 8 ancestors');
    }

    public function testRemovedFrameHandsItsChildrenToTheFrameOutside(): void {
        [$f1, $f2, $s] = [self::id(1), self::id(2), self::id(3)];
        $this->h->apply([H::put($f1, H::frame(['x' => 1000, 'y' => 500]), 'frame'), H::put($f2, H::frame(['x' => 100, 'y' => 50, 'w' => 400, 'h' => 300, 'parent' => $f1]), 'frame'),
            H::put($s, H::sticky(['x' => 10, 'y' => 20, 'parent' => $f2]))]);
        $this->assertSame(['ok'], $this->h->apply([H::remove($f2)])[1]);
        $it = $this->h->store->live(1, $s);
        $this->assertSame([$f1, 110.0, 70.0], [$it['parent'], $it['x'], $it['y']], 'into f1, the same absolute place');
    }

    public function testRemovingBothFramesHandsChildrenToTheBoard(): void {
        [$f1, $f2, $s, $f3] = [self::id(1), self::id(2), self::id(3), self::id(4)];
        $this->h->apply([H::put($f1, H::frame(['x' => 1000, 'y' => 500]), 'frame'), H::put($f2, H::frame(['x' => 100, 'y' => 50, 'w' => 400, 'h' => 300, 'parent' => $f1]), 'frame'),
            H::put($f3, H::frame(['x' => 5, 'y' => 5, 'w' => 100, 'h' => 100, 'parent' => $f2]), 'frame'),
            H::put($s, H::sticky(['x' => 10, 'y' => 20, 'parent' => $f2]))]);
        $this->assertSame(['ok', 'ok'], $this->h->apply([H::remove($f1), H::remove($f2)])[1]);
        $it = $this->h->store->live(1, $s);
        $this->assertSame([null, 1110.0, 570.0], [$it['parent'], $it['x'], $it['y']]);
        $in = $this->h->store->live(1, $f3);
        $this->assertSame([null, 1105.0, 555.0], [$in['parent'], $in['x'], $in['y']], 'an inner frame goes along');
    }

    public function testANoteOrFrameDroppedIntoARemovedInnerFrameKeepsItsPlace(): void {
        // round 2 (fresh review): B removed I, A has not seen it and drops into I
        [$o, $i, $s, $g] = [self::id(1), self::id(2), self::id(3), self::id(4)];
        $this->h->apply([H::put($o, H::frame(['x' => 1000, 'y' => 1000, 'w' => 3000, 'h' => 3000]), 'frame'),
            H::put($i, H::frame(['x' => 100, 'y' => 100, 'w' => 900, 'h' => 900, 'parent' => $o]), 'frame'),
            H::put($s, H::sticky(['x' => 5000])), H::put($g, H::frame(['x' => 6000, 'w' => 100, 'h' => 100]), 'frame')]);
        $this->h->apply([H::remove($i)]);
        $this->assertSame(['ok'], $this->h->apply([H::patch($s, ['x' => 10, 'y' => 10, 'parent' => $i])])[1]);
        $it = $this->h->store->live(1, $s);
        $this->assertSame([$o, 110.0, 110.0], [$it['parent'], $it['x'], $it['y']], 'into O, absolute (1110, 1110) kept');
        $this->assertSame(['ok'], $this->h->apply([H::patch($g, ['x' => 20, 'y' => 20, 'parent' => $i])])[1]);
        $it = $this->h->store->live(1, $g);
        $this->assertSame([$o, 120.0, 120.0], [$it['parent'], $it['x'], $it['y']], 'a frame alike');
        // both outer frames removed too: the root at the full absolute place
        $this->h->apply([H::remove($o)]);
        $n = self::id(7);
        $this->assertSame(['ok'], $this->h->apply([H::put($n, H::sticky(['x' => 1, 'y' => 2, 'parent' => $i]))])[1]);
        $it = $this->h->store->live(1, $n);
        $this->assertSame([null, 1101.0, 1102.0], [$it['parent'], $it['x'], $it['y']]);
    }

    public function testConnectorEndOfANoteInAnInnerFrame(): void {
        [$f1, $f2, $s, $c] = [self::id(1), self::id(2), self::id(3), self::id(4)];
        $this->h->apply([H::put($f1, H::frame(['x' => 1000, 'y' => 500]), 'frame'), H::put($f2, H::frame(['x' => 100, 'y' => 50, 'w' => 400, 'h' => 300, 'parent' => $f1]), 'frame'),
            H::put($s, H::sticky(['x' => 10, 'y' => 20, 'parent' => $f2])),
            H::put($c, H::connector(['item' => $s], ['x' => 0, 'y' => 0]), 'connector')]);
        $this->assertSame(['ok'], $this->h->apply([H::remove($s)])[1]);
        // the centre of the note: 1000 + 100 + 10 + 100, 500 + 50 + 20 + 100
        $this->assertSame(['x' => 1210.0, 'y' => 670.0], $this->h->store->live(1, $c)['data']['start']);
    }

    public function testALockedInnerFrameMovesWithItsFrame(): void {
        [$f1, $f2] = [self::id(1), self::id(2)];
        $this->h->apply([H::put($f1, H::frame(), 'frame'), H::put($f2, H::frame(['x' => 10, 'y' => 10, 'w' => 100, 'h' => 100, 'parent' => $f1]), 'frame')]);
        $this->h->store->seedLock(1, $f2, 'pidcarol00000001', 'Carol');
        $this->assertSame(['ok'], $this->h->apply([H::patch($f1, ['x' => 2000, 'y' => 0, 'parent' => null])])[1]);
        $this->assertSame([$f1, 10.0], [$this->h->store->live(1, $f2)['parent'], $this->h->store->live(1, $f2)['x']]);
        $this->assertSame(['itemlocked'], $this->h->apply([H::patch($f2, ['x' => 0, 'y' => 0, 'parent' => null])])[1]);
    }

    public function testPrivateWritingCoversTheFramesInsideItsFrame(): void {
        [$r, $in, $deep, $out, $n] = [self::id(1), self::id(2), self::id(3), self::id(4), self::id(5)];
        $bob = H::user('bob', Role::Edit);
        $this->h->apply([H::put($r, H::frame(['w' => 3000, 'h' => 3000]), 'frame'), H::put($in, H::frame(['x' => 10, 'y' => 10, 'w' => 900, 'h' => 900, 'parent' => $r]), 'frame'),
            H::put($deep, H::frame(['x' => 10, 'y' => 10, 'w' => 300, 'h' => 300, 'parent' => $in]), 'frame'), H::put($out, H::frame(['x' => 9000]), 'frame')]);
        $m = PrivateWriting::startAfter([], $r, $this->h->now - 1000, 'Alice');
        $this->h->store->metaWrite(1, null, json_encode($m));
        $this->assertSame(['ok'], $this->h->apply([H::put($n, H::sticky(['x' => 5, 'y' => 5, 'parent' => $deep, 'data' => ['text' => 'Geheim']]))], $bob)[1]);
        $raw = $this->h->syncRaw(['since' => 0], H::user());
        $this->assertStringNotContainsString('Geheim', $raw, 'sync');
        $this->assertSame(['covered' => true], self::byId(json_decode($raw, true))[$n]['data']);
        $rev = $this->h->store->boards[1]['rev'];
        $snap = $this->h->sync->snapshotJson(new AccessResult(H::user(), $rev, 0), 1, ['id' => 1, 'role' => 'owner'], null, $this->h->now);
        $this->assertStringNotContainsString('Geheim', $snap, 'snapshot');
        // the frame of its notes cannot leave the frame of private writing, for nobody
        $this->assertSame(['denied'], $this->h->apply([H::patch($deep, ['x' => 0, 'y' => 0, 'parent' => null])])[1]);
        $this->assertSame(['denied'], $this->h->apply([H::patch($in, ['x' => 0, 'y' => 0, 'parent' => $out])], $bob)[1]);
        $this->assertSame($in, $this->h->store->live(1, $deep)['parent']);
        // inside it, it moves freely, and the frame of private writing itself too
        $this->assertSame(['ok'], $this->h->apply([H::patch($deep, ['x' => 50, 'y' => 50, 'parent' => $r])])[1]);
        $this->assertSame(['ok'], $this->h->apply([H::patch($r, ['x' => 100, 'y' => 0, 'parent' => null])])[1]);
        $this->assertSame(['covered' => true], self::byId($this->h->syncDecoded(['since' => 0], H::user()))[$n]['data']);
        // the own note is never covered
        $this->assertSame('Geheim', self::byId($this->h->syncDecoded(['since' => 0], $bob))[$n]['data']['text']);
    }

    public function testWithFramesRule(): void {
        $priv = ['scope' => 'frame', 'frame' => 'R', 'at' => 0, 'by' => 'A', 'seq' => 1];
        $w = PrivateWriting::withFrames($priv, ['R' => null, 'A' => 'R', 'B' => 'A', 'C' => null, 'X' => 'Y', 'Y' => 'X']);
        $this->assertSame(['R', 'A', 'B'], array_keys($w['frames']), 'R and the frames below it; a cycle ends the walk');
        $this->assertTrue(PrivateWriting::leavesScope($w, 'B', 'C'));
        $this->assertTrue(PrivateWriting::leavesScope($w, 'B', null));
        $this->assertFalse(PrivateWriting::leavesScope($w, 'B', 'R'));
        $this->assertFalse(PrivateWriting::leavesScope($w, 'R', null), 'the frame itself may move');
        $this->assertFalse(PrivateWriting::leavesScope($w, 'C', null));
        $row = ['type' => 'sticky', 'deleted' => 0, 'created_by' => 'bob', 'created_at' => 5, 'parent_id' => 'B'];
        $this->assertTrue(PrivateWriting::hides($w, 'alice', $row));
        $this->assertFalse(PrivateWriting::hides($w, 'alice', ['parent_id' => 'C'] + $row));
    }
}
