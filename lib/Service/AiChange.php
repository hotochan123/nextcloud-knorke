<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Service;

/**
 * "Change with AI" (factory job 341), pure: what goes to the AI about a
 * selected diagram, the prompt, and the cleaned answer.
 *
 * Factory job 370: a BPMN process or a flowchart is changed through its
 * process text (board/processText.js of the client): the AI gets the
 * numbered text and the request (textPrompt) and answers only with the
 * changed text or a question (textAnswer); the client reads the text back
 * with its own parser, so the structure always comes from the code. The
 * list of changes for shapes of jobs 357 to 368 is gone.
 *
 * The mind map (frozen since job 369, never offered): the nodes are called
 * by keys() in the prompt (job 357); the answer is a list of changes (add,
 * delete, edit, move; job 358) that Knorke applies to the mind map it sent;
 * a node is named by its text (find(); the key is the fallback for equal
 * texts), the AI may ask back instead ({"question": …}, reply()) and says
 * in one sentence what it understood (job 364). The cleaned result is the
 * whole mind map afterwards; ref is the node key of a node that stays,
 * null for a new one.
 */
final class AiChange {
    /** Most shapes (or mind map nodes) before and after, most arrows. */
    public const MAX_NODES = 50;
    public const MAX_EDGES = 100;
    /** (Job 358) Most entries of a list of changes. */
    public const MAX_CHANGES = 300;
    /** (Job 362) Longest reason of an unusable answer for the second try (job 364: room for the list of steps). */
    public const WHY_MAX = 1000;
    /** (Job 364) Longest question of the AI and longest "understood" sentence. */
    public const QUESTION_MAX = 300;
    public const UNDERSTOOD_MAX = 300;
    /** (Job 368) The reason of an empty list with an "understood" sentence. */
    private const NONE = 'you described a change but listed none: give the changes, or ask a question';
    /** Shape kinds that are no part of a diagram here. */
    public const NOT_KINDS = ['image', 'tlBar', 'tlMilestone', 'chEvent', 'chPeriod'];
    /** (Job 370) Most code points of a process text (processText.js CHARS_MAX). */
    public const TEXT_MAX = 20000;
    /** (Job 370) Most code points of the parser's message for a second try. */
    public const ERROR_MAX = 300;
    /** (Job 370) The head line of a process text (processText.js). */
    private const HEAD_RE = '/\A\s*(prozess|process|flussdiagramm|flowchart)(\s|$)/iu';
    /** (Job 370) The first line of a question back. */
    private const QUESTION_RE = '/\A[*_\s]*(question|frage)[*_\s]*:[*_\s]*(.*)\z/iu';

    /**
     * (Job 370) The prompt of a change through the process text: the form of
     * the text, the numbered text, the request; with $fix the unusable
     * answer of the first try and the line the parser named.
     *
     * @param array{answer: string, error: string}|null $fix
     */
    public static function textPrompt(string $text, string $request, string $lang = 'en', ?array $fix = null): string {
        $de = str_starts_with(strtolower($lang), 'de');
        $example = $de
            ? "Prozess „Urlaubsantrag“\n1. Start\n2. Antrag ausfüllen (Rolle: Mitarbeiter)\n3. Entscheidung „Genug Tage?“ (Rolle: Teamleitung)\n  ja → 4\n  nein → 5\n4. Ende\n5. Antrag ablehnen (Rolle: Teamleitung)\n  → 4\n"
            : "Process \"Leave request\"\n1. Start\n2. Fill in the request (Role: Employee)\n3. Decision \"Enough days left?\" (Role: Team lead)\n  yes → 4\n  no → 5\n4. End\n5. Reject the request (Role: Team lead)\n  → 4\n";
        $out = "Change the process text below as the request says.\n"
            . 'A process text has a head line (Process or Flowchart, optionally with a quoted title), then one numbered step per line: '
            . '"<n>. <content>" with an optional " (Role: <name>)" at its end. The content is a keyword with an optional quoted text '
            . '(process: Start, End, Task, User task, Decision, Parallel, Wait, Message; flowchart: Start, End, Step, Decision, Document, Data), '
            . 'a shape kind in brackets like [bpmnInclusive], or a free text for a plain step. Arrow lines stand indented below their step: '
            . '"[<label> ]→ <m>" to step m, "→ End" when the step has no exit, "[Message] → <m>" for a message flow. '
            . 'A step without arrow lines that is no end leads to the next step. '
            . "German keywords (Prozess, Flussdiagramm, Aufgabe, Schritt, Entscheidung, Rolle, Ende, Nachricht) mean the same.\n"
            . "An example:\n" . $example
            . "The process text to change stands between the markers:\n<<<TEXT\n" . rtrim($text) . "\nTEXT>>>\n"
            . 'Answer only with the whole changed process text, from its head line on, nothing before or after it. '
            . 'Keep every line the request does not ask to change exactly as it is, character for character. '
            . 'Number the steps 1, 2, 3 … without gaps and fix the arrow targets when steps are inserted or removed. '
            . 'Write new texts in the language of the process text. At most ' . self::MAX_NODES . ' steps and ' . self::MAX_EDGES . " arrows.\n"
            . 'If the request asks to split, insert or replace steps but does not name the new steps, do not invent them: '
            . 'answer with one line "QUESTION: <one short question in ' . ($de ? 'German' : 'English') . ">\" instead of a text.\n"
            . AiLayout::requestPart($request);
        if ($fix !== null) {
            $out .= "\nYour last answer was not usable: " . $fix['error'] . ". It was:\n<<<ANSWER\n" . rtrim($fix['answer']) . "\nANSWER>>>\n"
                . 'Answer again with the whole corrected process text.';
        }
        return $out;
    }

    /**
     * (Job 370) The answer of a change through the process text: a question
     * (the first line not empty starts with QUESTION: or FRAGE:, any case),
     * or the text from its first head line on (code fences and the words
     * before it dropped, trailing spaces trimmed, one line end at its end).
     * Null: no head line, an empty question, or over TEXT_MAX.
     *
     * @return array{question: string}|array{text: string}|null
     */
    public static function textAnswer(mixed $out): ?array {
        $t = is_string($out) ? Input::text($out, PHP_INT_MAX) : null;
        if ($t === null) {
            return null;
        }
        $lines = preg_split('/\n/', $t) ?: [];
        $fence = static fn (string $l): bool => preg_match('/\A\s*```/', $l) === 1;
        foreach ($lines as $l) {
            if (trim($l) === '' || $fence($l)) {
                continue;
            }
            if (preg_match(self::QUESTION_RE, trim($l), $m) === 1) {
                $q = AiLayout::cleanText($m[2], self::QUESTION_MAX, false);
                return $q === '' ? null : ['question' => $q];
            }
            break;
        }
        $open = false;
        foreach ($lines as $i => $l) {
            if ($fence($l)) {
                $open = !$open;
                continue;
            }
            if (preg_match(self::HEAD_RE, $l) !== 1) {
                continue;
            }
            // inside a fence the text ends at its closing fence, words after it go
            $rest = [];
            foreach (array_slice($lines, $i) as $r) {
                if ($fence($r)) {
                    if ($open) {
                        break;
                    }
                    continue;
                }
                $rest[] = rtrim($r);
            }
            $text = trim(implode("\n", $rest));
            return mb_strlen($text, 'UTF-8') > self::TEXT_MAX ? null : ['text' => $text . "\n"];
        }
        return null;
    }

    /**
     * (Job 357) The keys of the nodes in a prompt: per id of $ids, in order,
     * 4 characters [a-z0-9] with a letter and a digit, never n<digits> (the
     * new ids of the answer), all different; derived from the ids only, so
     * the answer maps back without stored state.
     *
     * @param list<string> $ids item ids (shapes) or node keys (mind map)
     * @return list<string>
     */
    public static function keys(array $ids): array {
        $used = [];
        $out = [];
        foreach ($ids as $id) {
            for ($c = 0; ; $c++) {
                $k = substr(str_pad(base_convert(substr(hash('sha256', $id . '#' . $c), 0, 12), 16, 36), 4, '0', STR_PAD_LEFT), -4);
                if (preg_match('/[a-z]/', $k) === 1 && preg_match('/\d/', $k) === 1 && preg_match('/\An\d+\z/', $k) !== 1 && !isset($used[$k])) {
                    break;
                }
            }
            $used[$k] = true;
            $out[] = $k;
        }
        return $out;
    }

    /** (Job 364) Typographic quotes read as straight ones when a text names a node. */
    private const QUOTES = ['„' => '"', '“' => '"', '”' => '"', '‟' => '"', '«' => '"', '»' => '"',
        '‚' => "'", '‘' => "'", '’' => "'", '‛' => "'", '‹' => "'", '›' => "'"];

    /**
     * (Job 364) A text as an answer may name it: spaces folded, trimmed, any
     * case, typographic quotes as straight ones, one pair of quotes around
     * it dropped.
     */
    private static function textKey(string $t): string {
        $t = mb_strtolower(trim((string)preg_replace('/\s+/u', ' ', strtr($t, self::QUOTES))), 'UTF-8');
        if (preg_match('/\A(["\'])(.*)\1\z/su', $t, $m) === 1) {
            $t = trim($m[2]);
        }
        return $t;
    }

    /**
     * (Job 364) The node an answer names: a key of a node sent or the id of
     * a new node of this answer (any case), else the text of a node sent,
     * else the text of a new one (textKey(); of several hits only the ones
     * that do not go yet count). Null and a reason in plain words when no
     * node or several fit.
     *
     * @param array<string, array{match: string, label: string, new: bool, gone?: bool}> $nodes by key, the sent ones first
     * @return array{0: ?string, 1: string}
     */
    private static function find(mixed $v, array $nodes, string $noun = 'step'): array {
        $id = self::idOf($v);
        if ($id !== null && isset($nodes[$id])) {
            return [$id, ''];
        }
        $say = '"' . (is_scalar($v) ? AiLayout::cleanText((string)$v, 60, false) : '?') . '"';
        $t = is_string($v) ? self::textKey($v) : '';
        if ($t !== '') {
            foreach ([false, true] as $new) {
                $hit = array_values(array_map('strval', array_keys(array_filter($nodes, static fn (array $n): bool => $n['new'] === $new && $n['match'] === $t))));
                if (count($hit) > 1) {
                    $live = array_values(array_filter($hit, static fn (string $k): bool => !($nodes[$k]['gone'] ?? false)));
                    $hit = count($live) === 1 ? $live : $hit;
                }
                if (count($hit) === 1) {
                    return [$hit[0], ''];
                }
                if (count($hit) > 1) {
                    return [null, $say . ' fits ' . count($hit) . ' ' . $noun . 's, name them by id: '
                        . implode(', ', array_map(static fn (string $k): string => $k . ' ("' . $nodes[$k]['label'] . '")', $hit))];
                }
            }
        }
        $sent = array_filter($nodes, static fn (array $n): bool => !$n['new']);
        $all = array_map(static fn (string $k): string => '"' . ($sent[$k]['label'] !== '' ? $sent[$k]['label'] : $k) . '"', array_map('strval', array_keys($sent)));
        return [null, $say . ' fits no ' . $noun . '; ' . $noun . 's are: ' . implode(', ', $all)];
    }

    /**
     * (Job 364) What kind of answer it is beside a list of changes: a
     * question back (a non-empty "question" and no non-empty "changes"),
     * or nothing to change ("changes": [] and no question).
     *
     * @return array{question: ?string, nothing: bool}
     */
    public static function reply(mixed $out): array {
        $o = self::answer($out);
        $c = $o['changes'] ?? null;
        $some = is_array($c) && $c !== [];
        $q = $o === null ? '' : AiLayout::cleanText($o['question'] ?? null, self::QUESTION_MAX, false);
        // (job 368) an empty list with an "understood" sentence announced a change: unusable, not nothing
        return ['question' => !$some && $q !== '' ? $q : null, 'nothing' => is_array($c) && $c === [] && $q === '' && self::understood($out) === ''];
    }

    /** (Job 368) Does the answer list no change at all ("changes": [])? */
    public static function listsNone(mixed $out): bool {
        return (self::answer($out)['changes'] ?? null) === [];
    }

    /**
     * (Job 368) The answer as an object {understood?, question?, changes?}:
     * an object with one of these keys as it is; a bare op object as a list
     * of that one change; a bare list (a "[" before the first "{") as the
     * list of changes. Null: no object and no list.
     */
    private static function answer(mixed $out): ?array {
        if (is_string($out)) {
            $a = strpos($out, '[');
            $o = strpos($out, '{');
            $b = strrpos($out, ']');
            if ($a !== false && $b !== false && $b > $a && ($o === false || $a < $o)) {
                try {
                    $d = json_decode(substr($out, $a, $b - $a + 1), true, 64, JSON_THROW_ON_ERROR);
                    if (is_array($d) && array_is_list($d)) {
                        return ['changes' => $d];
                    }
                } catch (\JsonException) {
                    // no list: read it as an object
                }
            }
        }
        $obj = AiLayout::answerObject($out);
        if ($obj === null || array_key_exists('changes', $obj) || array_key_exists('question', $obj) || array_key_exists('understood', $obj)) {
            return $obj;
        }
        return is_string($obj['op'] ?? null) ? ['changes' => [$obj]] : $obj;
    }

    /** (Job 364) The "understood" sentence of an answer, '' when none. */
    private static function understood(mixed $out): string {
        return AiLayout::cleanText(self::answer($out)['understood'] ?? null, self::UNDERSTOOD_MAX, false);
    }

    /** @return list<string> the kinds a node may have (ItemRegistry without NOT_KINDS) */
    public static function kinds(): array {
        return array_values(array_diff(ItemRegistry::SHAPE_KINDS, self::NOT_KINDS));
    }

    /** Is the AiLayout::item a shape of a diagram? */
    public static function isPart(array $it): bool {
        $kind = $it['data']['kind'] ?? null;
        return $it['t'] === 'shape' && is_string($kind) && in_array($kind, self::kinds(), true);
    }

    /** @return ?string the item id an end of a connector is bound to */
    public static function endOf(array $connector, string $end): ?string {
        $ep = $connector['data'][$end] ?? null;
        return is_array($ep) && is_string($ep['item'] ?? null) ? $ep['item'] : null;
    }

    /**
     * The nodes of a mind map in breadth-first order (children by o, then key).
     *
     * @return list<array{key: string, parent: int, text: string}>|null null: not a mind map
     */
    public static function mindNodes(array $data): ?array {
        $pots = $data['nodes'] ?? null;
        if (!is_array($pots)) {
            return null;
        }
        $nodes = [];
        foreach ($pots as $pot) {
            if (!is_array($pot)) {
                return null;
            }
            foreach ($pot as $key => $n) {
                if (!is_array($n) || !is_string($n['o'] ?? null)) {
                    return null;
                }
                $nodes[(string)$key] = $n;
            }
        }
        $kids = [];
        $root = null;
        foreach ($nodes as $key => $n) {
            if (isset($n['p']) && is_string($n['p'])) {
                $kids[$n['p']][] = $key;
            } elseif ($root === null) {
                $root = $key;
            } else {
                return null;
            }
        }
        if ($root === null) {
            return null;
        }
        $text = static function (string $key) use ($data): string {
            $t = $data['texts'][Mindmaps::bucketOf($key)][$key] ?? '';
            return is_string($t) ? trim(RichText::plain($t)) : '';
        };
        $out = [['key' => $root, 'parent' => -1, 'text' => $text($root)]];
        for ($i = 0; $i < count($out) && count($out) <= Mindmaps::MAX_NODES; $i++) {
            $ks = $kids[$out[$i]['key']] ?? [];
            usort($ks, static fn (string $a, string $b): int => strcmp((string)$nodes[$a]['o'], (string)$nodes[$b]['o']) ?: strcmp($a, $b));
            foreach ($ks as $k) {
                $out[] = ['key' => $k, 'parent' => $i, 'text' => $text($k)];
            }
        }
        return $out;
    }

    /**
     * The prompt for a mind map (job 358: the answer is a list of changes).
     *
     * @param list<array{key: string, parent: int, text: string}> $nodes mindNodes
     */
    public static function treePrompt(array $nodes, string $request, string $lang = 'en'): string {
        $keys = self::keys(array_column($nodes, 'key'));
        $tree = array_map(static fn (array $n, int $i): array => ['id' => $keys[$i],'text' => $n['text'], 'children' => []], $nodes, array_keys($nodes));
        for ($i = count($nodes) - 1; $i > 0; $i--) {
            array_unshift($tree[$nodes[$i]['parent']]['children'], $tree[$i]);
        }
        return "Change the mind map below as the request says.\n"
            . 'The mind map as JSON: ' . self::json($tree[0]) . "\n"
            . self::answerForm(str_starts_with(strtolower($lang), 'de'), 'mind map')
            . 'Name a node by its text as "node":"..." (and "parent" by the text of the parent); '
            . "only when two nodes have the same text, name it by its id. Each change is one of:\n"
            . '{"op":"add","id":"n1","parent":"...","text":"..."} a new node under parent; new ids are n1, n2, ...' . "\n"
            . '{"op":"delete","node":"..."} delete a node with everything under it' . "\n"
            . '{"op":"edit","node":"...","text":"..."} a new text of a node' . "\n"
            . '{"op":"move","node":"...","parent":"..."} move a node with everything under it to another parent' . "\n"
            . 'The centre stays the centre: never delete or move it. '
            . 'After the change the mind map has at most ' . self::MAX_NODES . " nodes in total.\n"
            . "Keep each text short. Write new texts in the language of the mind map.\n"
            . AiLayout::requestPart($request);
    }

    /** (Job 364) The form of the answer: understood + changes, or a question back; in German or English. */
    private static function answerForm(bool $de, string $what): string {
        $lang = $de ? 'German' : 'English';
        return 'Answer with JSON only: {"understood":"<one sentence in ' . $lang . ': what you change>","changes":[...]}, '
            . 'a list of exactly the changes the request asks for and nothing else. '
            . 'Everything you do not name stays exactly as it is; never repeat the ' . $what . ".\n"
            . 'If the request leaves open what to change, answer {"question":"<one short question in ' . $lang . '>"} instead, without changes.' . "\n";
    }

    /** (Job 358) The list of changes of an answer, null: no object, no list, empty or too long, an entry without op. */
    private static function changeList(mixed $out): ?array {
        $c = self::answer($out)['changes'] ?? null;
        if (!is_array($c) || !array_is_list($c) || $c === [] || count($c) > self::MAX_CHANGES) {
            return null;
        }
        foreach ($c as $x) {
            if (!is_array($x) || !is_string($x['op'] ?? null)) {
                return null;
            }
        }
        return $c;
    }

    /** An id of an answer, lower case (keys() are lower case; any case names them). */
    private static function idOf(mixed $v): ?string {
        $id = AiLayout::flowId($v);
        return $id === null ? null : mb_strtolower($id, 'UTF-8');
    }

    /**
     * (Job 358) The answer for a mind map: a list of changes (treePrompt)
     * applied to the tree sent. A delete takes the node's subtree along.
     * Null: no list; an unknown op or node; an add with a used id, no text or
     * an unknown parent; a delete or move of the centre, of a new node
     * (delete) or twice; an edit with an empty text; a move into the node's
     * own subtree; an add, edit or move of a node that ends up in a deleted
     * subtree; more than MAX_NODES nodes afterwards. Breadth-first, parent
     * as index (root -1); siblings in their old order, then the new and
     * moved ones in list order.
     * (Job 364) Nodes and parents are named by key or text (find(); $why
     * says why a name fits no node or several); the result carries the
     * "understood" sentence.
     *
     * @param list<array{key: string, parent: int, text: string}> $before mindNodes
     * @return array{nodes: list<array{ref: ?string, parent: int, text: string}>, understood: string}|null
     */
    public static function tree(mixed $out, array $before, ?string &$why = null): ?array {
        $why = null;
        $list = self::changeList($out);
        if ($list === null) {
            if (self::listsNone($out) && self::understood($out) !== '') {
                $why = self::NONE;
            }
            return null;
        }
        $keys = self::keys(array_column($before, 'key'));
        $root = $keys[0];
        $nodes = [];
        $kids = [];
        foreach ($before as $i => $n) {
            $parent = $n['parent'] < 0 ? null : $keys[$n['parent']];
            $nodes[$keys[$i]] = ['ref' => $n['key'], 'parent' => $parent, 'text' => $n['text'], 'new' => false,
                'match' => self::textKey($n['text']), 'label' => AiLayout::cleanText($n['text'], 60, false)];
            $kids[$keys[$i]] = [];
            if ($parent !== null) {
                $kids[$parent][] = $keys[$i];
            }
        }
        // the key of the node a value names, null with $why set when none or several fit
        $find = static function (mixed $v) use (&$nodes, &$why): ?string {
            [$id, $bad] = self::find($v, $nodes, 'node');
            if ($id === null) {
                $why = AiLayout::cleanText($bad, self::WHY_MAX, false);
            }
            return $id;
        };
        $target = static fn (array $c): mixed => array_key_exists('node', $c) ? $c['node'] : ($c['id'] ?? null);
        $deleted = [];
        $named = [];
        $adds = [];
        foreach ($list as $c) {
            if ($c['op'] === 'add') {
                $id = self::idOf($c['id'] ?? null);
                $text = AiLayout::cleanText($c['text'] ?? null, AiLayout::NODE_MAX, false);
                if ($id === null || isset($nodes[$id]) || $text === '') {
                    return null;
                }
                $nodes[$id] = ['ref' => null, 'parent' => null, 'text' => $text, 'new' => true,
                    'match' => self::textKey($text), 'label' => AiLayout::cleanText($text, 60, false)];
                $kids[$id] = [];
                $adds[] = [$id, $c['parent'] ?? null];
                $named[$id] = true;
            } elseif ($c['op'] === 'delete') {
                $id = $find($target($c));
                if ($id === null || $id === $root || $nodes[$id]['new'] || isset($deleted[$id])) {
                    return null;
                }
                $deleted[$id] = true;
            }
        }
        foreach ($adds as [$id, $p]) {
            $p = $find($p);
            if ($p === null || $p === $id) {
                return null;
            }
            $nodes[$id]['parent'] = $p;
            $kids[$p][] = $id;
        }
        // a cycle among new nodes (n1 under n2 under n1) is caught below: they never reach the centre
        $moved = [];
        foreach ($list as $c) {
            $op = $c['op'];
            if ($op === 'add' || $op === 'delete') {
                continue;
            }
            if ($op !== 'edit' && $op !== 'move') {
                return null;
            }
            $id = $find($target($c));
            if ($id === null) {
                return null;
            }
            if ($op === 'edit') {
                $text = AiLayout::cleanText($c['text'] ?? null, AiLayout::NODE_MAX, false);
                if ($text === '') {
                    return null;
                }
                $nodes[$id]['text'] = $text;
                $named[$id] = true;
                continue;
            }
            $p = $find($c['parent'] ?? null);
            if ($id === $root || isset($moved[$id]) || $p === null) {
                return null;
            }
            for ($up = $p, $n = 0; $up !== null && $n <= count($nodes); $up = $nodes[$up]['parent'], $n++) {
                if ($up === $id) {
                    return null;
                }
            }
            $old = $nodes[$id]['parent'];
            $kids[$old] = array_values(array_filter($kids[$old], static fn (string $k): bool => $k !== $id));
            $nodes[$id]['parent'] = $p;
            $kids[$p][] = $id;
            $moved[$id] = true;
            $named[$id] = true;
        }
        $flat = [];
        $gone = [];
        $queue = [[$root, -1, false]];
        for ($q = 0; $q < count($queue); $q++) {
            [$id, $parent, $dead] = $queue[$q];
            $dead = $dead || isset($deleted[$id]);
            if ($dead) {
                $gone[$id] = true;
                if (isset($named[$id])) {
                    return null;
                }
            } else {
                if (count($flat) >= self::MAX_NODES) {
                    return null;
                }
                $flat[] = ['ref' => $nodes[$id]['ref'], 'parent' => $parent, 'text' => $nodes[$id]['text']];
            }
            $at = $dead ? -1 : count($flat) - 1;
            foreach ($kids[$id] as $k) {
                $queue[] = [$k, $at, $dead];
            }
        }
        if (count($queue) !== count($nodes)) {
            return null;
        }
        return ['nodes' => $flat, 'understood' => self::understood($out)];
    }

    private static function json(array $v): string {
        return json_encode($v, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }
}
