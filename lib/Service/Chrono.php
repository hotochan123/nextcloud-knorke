<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Service;

/**
 * Chronology (factory job 509): a frame with data.ch holds one line with
 * dates; its events (shape kind chEvent, data.at) and periods (chPeriod,
 * data.from, data.to) store their dates (client: src/model/chrono.js, golden
 * tests/fixtures/chrono-golden.json).
 *
 *   data.ch   {"start": chdate, "unit": "day"|"week"|"month"|"year", "scale": "even"|"log", "ref"?: chdate, "fw"?: int}
 *             unit other than year only with a start after Christ; never with
 *             data.lanes, data.cols, data.tl or groups; fw (job 513) the width
 *             of the future area of a logarithmic line, 1 … FW_MAX
 *   chdate    "YYYY-MM-DD" (a real date of 0001–9999), "YYYY" (0001–9999) or
 *             "-N" (N years before Christ, 1 ≤ N ≤ 10^11, no leading zero)
 */
final class Chrono {
    public const UNITS = ['day', 'week', 'month', 'year'];
    public const SCALES = ['even', 'log'];
    public const SIDES = ['above', 'below'];
    public const N_MAX = 100000000000;
    /** The widest future area (job 513; the widest frame, Lanes::MAX_W). */
    public const FW_MAX = 100000;
    private const KEYS = ['start', 'unit', 'scale', 'ref', 'fw'];

    /** Is $s a chdate? */
    public static function checkDate(mixed $s): bool {
        if (!is_string($s)) {
            return false;
        }
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})\z/', $s, $m) === 1) {
            $y = (int)$m[1];
            return $y >= 1 && checkdate((int)$m[2], (int)$m[3], $y);
        }
        if (preg_match('/^\d{4}\z/', $s) === 1) {
            return (int)$s >= 1;
        }
        if (preg_match('/^-([1-9]\d{0,11})\z/', $s, $m) === 1) {
            return (int)$m[1] <= self::N_MAX;
        }
        return false;
    }

    /** Does data.ch have the form above? */
    public static function checkChrono(mixed $ch): bool {
        if (!PathOps::isMap($ch) || array_diff(array_map('strval', array_keys($ch)), self::KEYS) !== []) {
            return false;
        }
        $unit = $ch['unit'] ?? null;
        $scale = $ch['scale'] ?? null;
        if (!is_string($unit) || !in_array($unit, self::UNITS, true) || !is_string($scale) || !in_array($scale, self::SCALES, true)) {
            return false;
        }
        $start = $ch['start'] ?? null;
        if (!self::checkDate($start) || ($unit !== 'year' && str_starts_with((string)$start, '-'))) {
            return false;
        }
        if (array_key_exists('fw', $ch) && !(is_int($ch['fw']) && $ch['fw'] >= 1 && $ch['fw'] <= self::FW_MAX)) {
            return false;
        }
        return !array_key_exists('ref', $ch) || self::checkDate($ch['ref']);
    }

    /**
     * A frame's data.ch, when present (not null): of the form above, on a frame
     * without lanes, columns, groups and a timeline (Lanes::checkFrame).
     *
     * @param array<string, mixed> $data the frame's data
     */
    public static function checkFrame(array $data): bool {
        if (($data['ch'] ?? null) === null) {
            return true;
        }
        foreach (['lanes', 'cols', 'tl', 'lgroups', 'cgroups'] as $k) {
            if (($data[$k] ?? null) !== null) {
                return false;
            }
        }
        return self::checkChrono($data['ch']);
    }
}
