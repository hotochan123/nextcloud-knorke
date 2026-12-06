<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\ItemRegistry;
use OCA\Knorke\Service\Lanes;
use PHPUnit\Framework\TestCase;

/**
 * Factory job 291 (AK1): the form of data.tl of a timeline (Lanes::checkTimeline)
 * and the frame rule (Lanes::checkFrame: lanes, no columns, no groups), against
 * tests/fixtures/timeline-golden.json (which tests/js/model/timeline.test.mjs
 * reads as well); the two shape kinds of a bar and a milestone.
 */
final class TimelineTest extends TestCase {
    private static function golden(): array {
        return json_decode((string)file_get_contents(dirname(__DIR__, 2) . '/fixtures/timeline-golden.json'), true, 512, JSON_THROW_ON_ERROR);
    }

    public function testGoldenChecks(): void {
        $g = self::golden();
        $this->assertGreaterThanOrEqual(20, count($g['checks']));
        $wrong = [];
        foreach ($g['checks'] as $c) {
            if (Lanes::checkTimeline($c['tl']) !== $c['ok']) {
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

    public function testShapeKinds(): void {
        foreach (['tlBar', 'tlMilestone'] as $kind) {
            $this->assertNotNull(ItemRegistry::checkPatch('shape', ['data.kind' => $kind]), $kind);
        }
        $this->assertNull(ItemRegistry::checkPatch('shape', ['data.kind' => 'tlbar']));
    }
}
