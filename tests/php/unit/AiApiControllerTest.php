<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Controller\AiApiController;
use OCA\Knorke\Service\AiService;
use PHPUnit\Framework\TestCase;

/**
 * Route 60 lets through exactly the body fields AiService::start reads: a
 * field the service reads but the controller refuses makes that feature fail
 * with 400 every time (lanes of a diagram, the question, answer, process text
 * and second try of a change did, until this test).
 */
final class AiApiControllerTest extends TestCase {
    /** @return list<string> the keys of $body that AiService::start reads */
    private static function readByStart(): array {
        $m = new \ReflectionMethod(AiService::class, 'start');
        $lines = file((string)$m->getFileName());
        $src = implode('', array_slice($lines, $m->getStartLine() - 1, $m->getEndLine() - $m->getStartLine() + 1));
        preg_match_all("/\\\$body\\['([A-Za-z]+)'\\]/", $src, $hits);
        $keys = array_values(array_unique($hits[1]));
        sort($keys);
        return $keys;
    }

    public function testStartFieldsAreExactlyThoseTheServiceReads(): void {
        $read = self::readByStart();
        self::assertContains('kind', $read, 'the source of AiService::start was read');
        $allowed = AiApiController::START_FIELDS;
        sort($allowed);
        self::assertSame($read, $allowed);
    }

    public function testTheFieldsOfTheFrontendArePassed(): void {
        foreach (['lanes', 'question', 'answer', 'text', 'fix', 'base', 'prompt', 'shape'] as $f) {
            self::assertContains($f, AiApiController::START_FIELDS, $f);
        }
    }
}
