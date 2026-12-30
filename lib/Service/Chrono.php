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
 *   data.ch   {"start": chdate, "unit": "day"|"week"|"month"|"year", "scale": "even"|"lens"|"log", "ref"?: chdate, "fw"?: int}
 *             lens (job 549): an even line whose dense spots the clients stretch
 *             (computed from the events, never stored)
 *             unit other than year only with a start after Christ; never with
 *             data.lanes, data.cols, data.tl or groups; fw (job 513) the width
 *             of the future area of a logarithmic line, 1 … FW_MAX
 *             v (job 528) exactly 2: the version of design round 6 (a margin of 48,
 *             a power of ten 128 wide); cats (job 528) the categories, a list of at
 *             most CATS_MAX maps {id: 1–16 of [A-Za-z0-9_-], unique, name: 1–60
 *             characters, color: a palette key but white}
 *   data.chLine (job 564) {"y": int, "h": int}: the line lies y below the frame's top, laid
 *             for the frame's height h (1 ≤ h ≤ LINE_H_MAX, 1 ≤ y ≤ h − 1); only on a
 *             chronology; the clients draw the line in the middle when h is not the frame's
 *             height (an older client laid it anew)
 *   data.chUnitW (job 566) {"u": unit, "w": number}: one unit u of an even line is w wide
 *             (UW_MIN ≤ w ≤ UW_MAX, an int or a float); only on a chronology; the clients
 *             take 80 when u is not data.ch's unit (an older client changed it)
 *   data.chEnd (job 643) chdate: the right end of the line set by hand ("To", "later ›",
 *             "Extend line"); only on a chronology; the clients lay the line no shorter
 *             than it until "Fit to content" removes it (an older client ignores it)
 *   chdate    "YYYY-MM-DD" (a real date of 0001–9999), "YYYY" (0001–9999) or
 *             "-N" (N years before Christ, 1 ≤ N ≤ 10^11, no leading zero)
 */
final class Chrono {
    public const UNITS = ['day', 'week', 'month', 'year'];
    public const SCALES = ['even', 'lens', 'log'];
    public const SIDES = ['above', 'below'];
    public const N_MAX = 100000000000;
    /** The widest future area (job 513; the widest frame, Lanes::MAX_W). */
    public const FW_MAX = 100000;
    /** (Job 564) The highest frame a line's place is laid for (CH_H_MAX of the client). */
    public const LINE_H_MAX = 100000;
    /** (Job 566) The narrowest and widest unit of data.chUnitW. */
    public const UW_MIN = 0.0001;
    public const UW_MAX = 100000;
    private const KEYS = ['start', 'unit', 'scale', 'ref', 'fw', 'v', 'cats'];
    /** (Job 528) The kinds of an event, the looks of a period. */
    public const EV_KINDS = ['point', 'card', 'image', 'big'];
    public const DISPLAYS = ['line', 'bracket'];
    /** Job 530: the symbol of an event's card (Phosphor names; registry.js ENUMS.chIcons). */
    public const ICONS = ['circle', 'star', 'flag', 'warning', 'info', 'lightbulb', 'heart', 'users', 'house', 'map-pin', 'calendar-blank', 'check-circle'];
    /** (Job 528) Categories: their number, a name's length, their colours (the palette keys but white). */
    public const CATS_MAX = 12;
    public const CAT_NAME_MAX = 60;
    public const CAT_COLORS = ['hellblau', 'tuerkis', 'salbei', 'gelb', 'orange', 'koralle', 'rosa', 'lila', 'indigo', 'sand', 'grau', 'schwarz'];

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
        if (array_key_exists('v', $ch) && $ch['v'] !== 2) {
            return false;
        }
        if (array_key_exists('cats', $ch) && !self::checkCats($ch['cats'])) {
            return false;
        }
        return !array_key_exists('ref', $ch) || self::checkDate($ch['ref']);
    }

    /** (Job 528) Is $cats a list of categories (see above)? */
    public static function checkCats(mixed $cats): bool {
        if (!is_array($cats) || !array_is_list($cats) || count($cats) > self::CATS_MAX) {
            return false;
        }
        $ids = [];
        foreach ($cats as $c) {
            if (!PathOps::isMap($c) || array_diff(array_map('strval', array_keys($c)), ['id', 'name', 'color']) !== []) {
                return false;
            }
            $id = $c['id'] ?? null;
            $name = $c['name'] ?? null;
            $color = $c['color'] ?? null;
            if (!is_string($id) || preg_match('/^[A-Za-z0-9_-]{1,16}\z/', $id) !== 1 || isset($ids[$id])) {
                return false;
            }
            if (!is_string($name) || $name === '' || mb_strlen($name, 'UTF-8') > self::CAT_NAME_MAX) {
                return false;
            }
            if (!is_string($color) || !in_array($color, self::CAT_COLORS, true)) {
                return false;
            }
            $ids[$id] = true;
        }
        return true;
    }

    /** (Job 564) Is $line a line's place {y, h} (see above)? */
    public static function checkLine(mixed $line): bool {
        if (!PathOps::isMap($line)) {
            return false;
        }
        $keys = array_map('strval', array_keys($line));
        sort($keys);
        if ($keys !== ['h', 'y']) {
            return false;
        }
        $y = $line['y'];
        $h = $line['h'];
        return is_int($h) && is_int($y) && $h >= 1 && $h <= self::LINE_H_MAX && $y >= 1 && $y <= $h - 1;
    }

    /** (Job 566) Is $uw a unit width {u, w} (see above)? */
    public static function checkUnitW(mixed $uw): bool {
        if (!PathOps::isMap($uw)) {
            return false;
        }
        $keys = array_map('strval', array_keys($uw));
        sort($keys);
        if ($keys !== ['u', 'w']) {
            return false;
        }
        $w = $uw['w'];
        if (!in_array($uw['u'], self::UNITS, true) || !(is_int($w) || is_float($w)) || !is_finite((float)$w)) {
            return false;
        }
        return $w >= self::UW_MIN && $w <= self::UW_MAX;
    }

    /**
     * A frame's data.ch, when present (not null): of the form above, on a frame
     * without lanes, columns, groups and a timeline (Lanes::checkFrame); (job 564)
     * data.chLine, when present, of its form and only with data.ch; (job 566) data.chUnitW the same; (job 643)
     * data.chEnd the same.
     *
     * @param array<string, mixed> $data the frame's data
     */
    public static function checkFrame(array $data): bool {
        if (($data['ch'] ?? null) === null) {
            // (job 564) a line's place only on a chronology
            return ($data['chLine'] ?? null) === null && ($data['chUnitW'] ?? null) === null && ($data['chEnd'] ?? null) === null;
        }
        // (job 643) the end set by hand
        if (($data['chEnd'] ?? null) !== null && !self::checkDate($data['chEnd'])) {
            return false;
        }
        if (($data['chUnitW'] ?? null) !== null && !self::checkUnitW($data['chUnitW'])) {
            return false;
        }
        if (($data['chLine'] ?? null) !== null && !self::checkLine($data['chLine'])) {
            return false;
        }
        foreach (['lanes', 'cols', 'tl', 'lgroups', 'cgroups'] as $k) {
            if (($data[$k] ?? null) !== null) {
                return false;
            }
        }
        return self::checkChrono($data['ch']);
    }
}
