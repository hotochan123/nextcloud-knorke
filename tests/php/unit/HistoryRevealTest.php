<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\FastCache;
use OCA\Knorke\Service\HistoryStore;
use OCA\Knorke\Service\MetaService;
use OCA\Knorke\Service\ModerationService;
use OCA\Knorke\Tests\Support\EpochStub;
use OCA\Knorke\Tests\Support\Fake;
use OCA\Knorke\Tests\Support\HistoryHarness;
use OCA\Knorke\Tests\Support\MemoryCache;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Board history state at a reveal of private writing (factory job 319): the
 * reveal writes an automatic state right after its COMMIT, at most one a
 * minute; the hourly rhythm ignores it; covered notes in frames inside the
 * frame of private writing stay out of every state.
 */
final class HistoryRevealTest extends TestCase {
    private const NOW = 1_762_000_000_000;
    private const MIN = 60 * 1000;
    private const H = 3600 * 1000;
    private const NOTE = '01JV0000000000000000000002';

    private HistoryHarness $h;
    private int $board;
    /** @var list<string> */
    private array $warnings = [];

    protected function setUp(): void {
        $this->h = new HistoryHarness();
        $this->board = $this->h->sql->addBoard('alice', 'Retro', 5);
        $this->h->item($this->board, '01JV0000000000000000000001', 'sticky', ['text' => 'Before'], [], null, 'u:bob', 10);
    }

    private function moderation(?HistoryStore $history = null): ModerationService {
        $cache = new FastCache((new MemoryCache())->factory(), (new EpochStub())->epoch());
        $meta = new MetaService($this->h->boards, $cache, $this->h->sql->connection());
        $logger = Fake::of(LoggerInterface::class, [
            'warning' => function ($m, array $c = []): void {
                $this->warnings[] = (string)$m;
            },
        ]);
        return new ModerationService($meta, $this->h->items, $history ?? $this->h->history, $logger);
    }

    /** Private writing on the whole board, then a note of Bob's that it covers. */
    private function startWithSecret(ModerationService $mod): void {
        $mod->privateWriting(HistoryHarness::owner(), $this->board, 'start', null, self::NOW);
        $this->h->item($this->board, self::NOTE, 'sticky', ['text' => 'SECRET'], [], null, 'u:bob', self::NOW + 1000);
    }

    /** @return list<array<string, mixed>> the meta files of the board's states, newest first */
    private function metas(): array {
        $out = [];
        foreach ($this->h->files[HistoryStore::FOLDER . $this->board] ?? [] as $name => $content) {
            if (str_ends_with($name, '.meta.json')) {
                $out[] = json_decode($content, true);
            }
        }
        usort($out, static fn (array $a, array $b): int => [$b['at'], $b['id']] <=> [$a['at'], $a['id']]);
        return $out;
    }

    private function stateRaw(string $sid): string {
        return $this->h->files[HistoryStore::FOLDER . $this->board][$sid . '.state.json'];
    }

    // AK1
    public function testRevealWritesOneAutomaticStateWithTheRevealedNotes(): void {
        $mod = $this->moderation();
        $this->startWithSecret($mod);
        $this->assertSame([], $this->metas(), 'start writes no state');
        $out = $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW + 2 * self::MIN);
        $this->assertArrayNotHasKey('private', $out['meta']);
        $metas = $this->metas();
        $this->assertCount(1, $metas);
        $this->assertSame(['auto', 'reveal', null, null, self::NOW + 2 * self::MIN],
            [$metas[0]['kind'], $metas[0]['cause'], $metas[0]['name'], $metas[0]['by'], $metas[0]['at']]);
        $this->assertStringContainsString('SECRET', $this->stateRaw($metas[0]['id']), 'the revealed note is in the state');
        // the list keeps its form: an automatic state
        $list = $this->h->history->listFor(HistoryHarness::owner(), $this->board);
        $this->assertSame(['id', 'at', 'kind', 'name', 'sketch'], array_keys($list[0]));
        $this->assertSame('auto', $list[0]['kind']);
        $this->assertSame([], $this->warnings);
    }

    // AK2
    public function testRevealWithoutPrivateWritingWritesNoState(): void {
        $mod = $this->moderation();
        $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW);
        $this->assertSame([], $this->metas());
        // a second reveal after a real one: nothing more either
        $this->startWithSecret($mod);
        $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW + 2 * self::MIN);
        $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW + 5 * self::MIN);
        $this->assertCount(1, $this->metas());
    }

    // AK3, risk: start/reveal clicked over and over
    public function testAtMostOneRevealStateAMinute(): void {
        $mod = $this->moderation();
        $t = self::NOW;
        for ($i = 0; $i < 30; $i++) {
            $mod->privateWriting(HistoryHarness::owner(), $this->board, 'start', null, $t);
            $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, $t + 1000);
            $t += 4000;
        }
        $this->assertCount(2, $this->metas(), '120 s of clicking: one state at 0 s, one at 61 s');
        $h = $this->h->history;
        $this->assertFalse($h->revealCapture($this->board, self::NOW + 1000 + self::MIN + 59_999));
        $this->assertTrue($h->revealCapture($this->board, self::NOW + 1000 + 3 * self::MIN));
    }

    // AK4
    public function testAFailingStateNeverChangesTheRevealAnswer(): void {
        $broken = new class() extends HistoryStore {
            public function __construct() {
            }

            public function revealCapture(int $board, int $nowMs): bool {
                throw new \RuntimeException('disk full');
            }
        };
        $mod = $this->moderation($broken);
        $this->startWithSecret($mod);
        $seq = $mod->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW + self::MIN);
        $this->assertArrayNotHasKey('private', $seq['meta']);
        $this->assertSame(1, $seq['meta']['privateSeq']);
        $this->assertSame(['Knorke: board history state at reveal failed'], $this->warnings);
        // without a history store (tests, older wiring) the reveal works as before
        $plain = new ModerationService(new MetaService($this->h->boards, new FastCache((new MemoryCache())->factory(), (new EpochStub())->epoch()),
            $this->h->sql->connection()), $this->h->items);
        $plain->privateWriting(HistoryHarness::owner(), $this->board, 'start', null, self::NOW + 2 * self::MIN);
        $this->assertArrayNotHasKey('private', $plain->privateWriting(HistoryHarness::owner(), $this->board, 'reveal', null, self::NOW + 3 * self::MIN)['meta']);
    }

    // AK5
    public function testTheHourlyRhythmIgnoresRevealStates(): void {
        $h = $this->h->history;
        $this->assertTrue($h->autoCapture($this->board, self::NOW), 'first hourly state');
        $this->h->setRev($this->board, 6);
        $this->assertTrue($h->revealCapture($this->board, self::NOW + 50 * self::MIN));
        $this->assertFalse($h->autoCapture($this->board, self::NOW + 56 * self::MIN), 'same rev as the reveal state: nothing new');
        $this->h->setRev($this->board, 7);
        $this->assertFalse($h->autoCapture($this->board, self::NOW + 54 * self::MIN), 'within 55 min of the hourly state');
        $this->assertTrue($h->autoCapture($this->board, self::NOW + 57 * self::MIN), '7 min after the reveal state, 57 after the hourly one');
        $this->assertSame([null, 'reveal', null], array_map(static fn (array $m): ?string => $m['cause'] ?? null, $this->metas()));
    }

    // AK6, risk: a note in a frame inside the frame of private writing
    public function testCoveredNotesInNestedFramesStayOutOfEveryState(): void {
        $f = '01JVFRAME0000000000000000F';
        $g = '01JVFRAME0000000000000000G';
        $this->h->item($this->board, $f, 'frame', ['title' => 'Outer'], [], null, 'u:alice', 10);
        $this->h->item($this->board, $g, 'frame', ['title' => 'Inner'], [], $f, 'u:alice', 10);
        $this->h->setMeta($this->board, ['private' => ['scope' => 'frame', 'frame' => $f, 'at' => 100, 'by' => 'Alice', 'seq' => 1]]);
        $this->h->item($this->board, self::NOTE, 'sticky', ['text' => 'SECRET'], [], $g, 'u:bob', 200);
        $this->h->item($this->board, '01JV0000000000000000000003', 'sticky', ['text' => 'OUTSIDE'], [], null, 'u:bob', 200);
        $this->assertTrue($this->h->history->autoCapture($this->board, self::NOW));
        $named = $this->h->history->createNamed(HistoryHarness::owner(), $this->board, 'during', self::NOW + 1000);
        foreach ($this->metas() as $m) {
            $raw = $this->stateRaw($m['id']);
            $this->assertStringNotContainsString('SECRET', $raw);
            $this->assertStringNotContainsString(self::NOTE, $raw);
            $this->assertStringContainsString('OUTSIDE', $raw, 'a note outside the frame stays');
        }
        $this->assertSame($named['id'], $this->metas()[0]['id']);
    }

    // AK7
    public function testRevealStatesAreKeptLikeAutomaticOnes(): void {
        $h = $this->h->history;
        $this->assertTrue($h->revealCapture($this->board, self::NOW));
        $this->assertTrue($h->revealCapture($this->board, self::NOW + 2 * self::H));
        $this->assertSame(0, $h->prune($this->board, self::NOW + 20 * self::H), 'all of the last 24 hours stay');
        // two days later: the newest of that UTC day stays (both lie on one day unless NOW is late in it)
        $day = static fn (int $ms): string => gmdate('Y-m-d', intdiv($ms, 1000));
        $sameDay = $day(self::NOW) === $day(self::NOW + 2 * self::H);
        $this->assertSame($sameDay ? 1 : 0, $h->prune($this->board, self::NOW + 48 * self::H));
        $this->assertSame(0, count($this->metas()) - ($sameDay ? 1 : 2));
        $this->assertSame(count($this->metas()), $h->prune($this->board, self::NOW + 31 * 24 * self::H), 'nothing after 30 days');
        $this->assertSame([], $this->metas());
    }
}
