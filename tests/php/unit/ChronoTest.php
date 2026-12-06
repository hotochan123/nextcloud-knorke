<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\Chrono;
use OCA\Knorke\Service\ItemRegistry;
use OCA\Knorke\Service\Lanes;
use PHPUnit\Framework\TestCase;

/**
 * Factory job 509 (AK1): the dates of a chronology (Chrono::checkDate), its
 * data.ch (Chrono::checkChrono) and the frame rule (Lanes::checkFrame: no
 * lanes, columns or timeline) against tests/fixtures/chrono-golden.json
 * (which tests/js/model/chrono.test.mjs reads as well); the two shape kinds
 * and their date fields.
 */
final class ChronoTest extends TestCase {
    private static function golden(): array {
        return json_decode((string)file_get_contents(dirname(__DIR__, 2) . '/fixtures/chrono-golden.json'), true, 512, JSON_THROW_ON_ERROR);
    }

    public function testGoldenDates(): void {
        $wrong = [];
        foreach (self::golden()['dates'] as $c) {
            if (Chrono::checkDate($c['value']) !== $c['ok']) {
                $wrong[] = $c['name'];
            }
        }
        $this->assertSame([], $wrong);
    }

    public function testGoldenChronos(): void {
        $wrong = [];
        foreach (self::golden()['chronos'] as $c) {
            if (Chrono::checkChrono($c['ch']) !== $c['ok']) {
                $wrong[] = $c['name'];
            }
        }
        $this->assertSame([], $wrong);
    }

    public function testGoldenFrames(): void {
        $wrong = [];
        foreach (self::golden()['frames'] as $c) {
            if (Lanes::checkFrame($c['data']) !== $c['ok']) {
                $wrong[] = $c['name'];
            }
        }
        $this->assertSame([], $wrong);
    }

    public function testShapeKindsAndFields(): void {
        foreach (['chEvent', 'chPeriod'] as $kind) {
            $this->assertNotNull(ItemRegistry::checkPatch('shape', ['data.kind' => $kind]), $kind);
        }
        $this->assertNotNull(ItemRegistry::checkPatch('shape', ['data.at' => '-65000000', 'data.side' => 'below']));
        $this->assertNotNull(ItemRegistry::checkPatch('shape', ['data.from' => '1939', 'data.to' => '1945-05-08']));
        $this->assertNull(ItemRegistry::checkPatch('shape', ['data.at' => '2026-13-01']));
        $this->assertNull(ItemRegistry::checkPatch('shape', ['data.at' => str_repeat('1', 10000)]));
        $this->assertNull(ItemRegistry::checkPatch('shape', ['data.side' => 'left']));
    }
}
