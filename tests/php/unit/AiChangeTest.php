<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Service\AiChange;
use PHPUnit\Framework\TestCase;

/**
 * "Change with AI" (factory job 341, AK2): the input, the prompts and the
 * cleaned answers of AiChange; job 357: keys instead of numbers, the
 * plausibility check, the delete case of the user's report; job 362: the
 * ops that rewire the arrows (insert_after, insert_before, remove). Job 370:
 * the list of changes for shapes is gone; a change through the process text
 * (textPrompt, textAnswer).
 */
final class AiChangeTest extends TestCase {
    private static function shape(string $id, string $kind, string $text): array {
        return ['id' => $id, 't' => 'shape', 'data' => ['kind' => $kind, 'text' => $text]];
    }

    /** @return list<string> the keys of A, B, C */
    private static function k(): array {
        return AiChange::keys(['A', 'B', 'C']);
    }

    public function testKeysCannotBeCountedThrough(): void {
        // job 357 AK1
        $k = self::k();
        $this->assertSame($k, AiChange::keys(['A', 'B', 'C']), 'the same ids give the same keys');
        $this->assertCount(3, array_unique($k));
        $ids = array_map(static fn (int $i): string => sprintf('01JX%022d', $i), range(1, 50));
        $many = AiChange::keys($ids);
        $this->assertCount(50, array_unique($many));
        foreach (array_merge($k, $many) as $key) {
            $this->assertMatchesRegularExpression('/\A(?=.*[a-z])(?=.*\d)[a-z0-9]{4}\z/', $key);
            $this->assertDoesNotMatchRegularExpression('/\An\d+\z/', $key);
        }
        $this->assertSame(AiChange::keys(['X', 'X']), array_values(array_unique(AiChange::keys(['X', 'X']))), 'twice the same id: two keys');
    }

    public function testDiagramPartsStayAsBefore(): void {
        $this->assertTrue(AiChange::isPart(self::shape('A', 'bpmnTask', 'x')));
        $this->assertFalse(AiChange::isPart(self::shape('I', 'image', '')));
        $this->assertFalse(AiChange::isPart(['id' => 'N', 't' => 'sticky', 'data' => ['text' => 'n']]));
        // job 370 AK4: the list of changes for shapes is gone
        $this->assertFalse(method_exists(AiChange::class, 'shapes'));
        $this->assertFalse(method_exists(AiChange::class, 'shapePrompt'));
        $this->assertFalse(method_exists(AiChange::class, 'shapeInput'));
    }

    private const LEAVE = "Prozess „Urlaub“\n1. Start\n2. Antrag stellen (Rolle: Mitarbeiter)\n3. Entscheidung „Genehmigt?“ (Rolle: Teamleitung)\n  ja → 4\n  nein → 5\n4. Ende\n5. Antrag abgelehnt (Rolle: Teamleitung)\n  → 4\n";

    public function testTextPromptCarriesTheTextTheRequestAndTheRules(): void {
        // job 370 AK4
        $p = AiChange::textPrompt(self::LEAVE, 'Teile „Antrag abgelehnt“ in Begründen und Informieren', 'de_DE');
        $this->assertStringContainsString("<<<TEXT\n" . rtrim(self::LEAVE) . "\nTEXT>>>", $p);
        $this->assertStringContainsString("<<<REQUEST\nTeile „Antrag abgelehnt“ in Begründen und Informieren\nREQUEST>>>", $p);
        foreach (['character for character', 'Answer only with the whole changed process text', 'without gaps', 'QUESTION:', 'in German', 'Prozess „Urlaubsantrag“'] as $want) {
            $this->assertStringContainsString($want, $p);
        }
        $this->assertStringNotContainsString('not usable', $p);
        $en = AiChange::textPrompt(self::LEAVE, 'x', 'en');
        $this->assertStringContainsString('in English', $en);
        $this->assertStringContainsString('Process "Leave request"', $en);
        $fix = AiChange::textPrompt(self::LEAVE, 'x', 'en', ['answer' => "Prozess\n1. Start\n3. Ende\n", 'error' => 'Line 3: the step number must be 2']);
        $this->assertStringContainsString("Your last answer was not usable: Line 3: the step number must be 2. It was:\n<<<ANSWER\nProzess\n1. Start\n3. Ende\nANSWER>>>", $fix);
        $this->assertStringEndsWith('Answer again with the whole corrected process text.', $fix);
    }

    public function testTextAnswerIsTheTextOrAQuestion(): void {
        // job 370 AK4
        $this->assertSame(['text' => self::LEAVE], AiChange::textAnswer(self::LEAVE));
        $this->assertSame(['text' => self::LEAVE], AiChange::textAnswer("Hier ist der geänderte Text:\n\n```text\n" . self::LEAVE . "```\nViel Erfolg!\n"), 'fence and words before dropped');
        $this->assertSame(['text' => "Flowchart\n1. Start\n2. End\n"], AiChange::textAnswer("```\nFlowchart   \r\n1. Start\r\n2. End\n```"));
        $this->assertSame(['question' => 'In welche Schritte soll „Antrag abgelehnt“ geteilt werden?'],
            AiChange::textAnswer("QUESTION: In welche Schritte soll „Antrag abgelehnt“ geteilt werden?\n"));
        $this->assertSame(['question' => 'Welche?'], AiChange::textAnswer("**Frage:** Welche?"));
        $this->assertSame(300, mb_strlen(AiChange::textAnswer('Question: ' . str_repeat('ä', 400))['question']));
        $this->assertSame(['question' => '<b>x</b>'], AiChange::textAnswer('question: <b>x</b>'), 'text only, the client shows it as text');
        foreach (['' => 'empty', "Ich habe nichts geändert.\n1. Start" => 'no head line', 'QUESTION:   ' => 'an empty question', "Prozessablauf\n1. Start" => 'a word that only starts with the keyword'] as $out => $case) {
            $this->assertNull(AiChange::textAnswer((string)$out), $case);
        }
        $this->assertNull(AiChange::textAnswer(null));
        $this->assertNull(AiChange::textAnswer("Process\n" . str_repeat('x', 20000)), 'over 20 000 code points');
        $this->assertNotNull(AiChange::textAnswer("Process\n" . str_repeat('x', 19990)));
    }

    /** A list of changes as the AI answers (job 358). */
    private static function changes(array ...$c): string {
        return "```json\n" . json_encode(['changes' => $c], JSON_UNESCAPED_UNICODE) . "\n```";
    }


    private static function mind(): array {
        return ['nodes' => ['ba' => ['naaaaaaaa' => ['o' => 'i0'], 'naaaaaaab' => ['o' => 'i1', 'p' => 'naaaaaaaa'], 'naaaaaaac' => ['o' => 'i0', 'p' => 'naaaaaaab']],
            'bb' => ['nbaaaaaaa' => ['o' => 'i0', 'p' => 'naaaaaaaa']]],
            'texts' => ['ba' => ['naaaaaaaa' => 'Centre', 'naaaaaaab' => 'Second', 'naaaaaaac' => 'Leaf'], 'bb' => ['nbaaaaaaa' => 'First']]];
    }

    public function testMindMapGoesAsATreeAndComesBackAsChanges(): void {
        // job 357 AK5, job 358 AK4, AK5
        $nodes = AiChange::mindNodes(self::mind());
        $this->assertSame([
            ['key' => 'naaaaaaaa', 'parent' => -1, 'text' => 'Centre'],
            ['key' => 'nbaaaaaaa', 'parent' => 0, 'text' => 'First'],
            ['key' => 'naaaaaaab', 'parent' => 0, 'text' => 'Second'],
            ['key' => 'naaaaaaac', 'parent' => 2, 'text' => 'Leaf'],
        ], $nodes, 'children by o');
        [$c, $f, $s, $l] = AiChange::keys(array_column($nodes, 'key'));
        $p = AiChange::treePrompt($nodes, 'more ideas');
        $this->assertStringContainsString('{"id":"' . $c . '","text":"Centre","children":[{"id":"' . $f . '","text":"First","children":[]},{"id":"' . $s . '","text":"Second","children":[{"id":"' . $l . '","text":"Leaf","children":[]}]}]}', $p);
        foreach (['"changes"', '"op":"add"', '"op":"delete"', '"op":"edit"', '"op":"move"'] as $want) {
            $this->assertStringContainsString($want, $p);
        }
        $tree = static fn (array ...$ch) => AiChange::tree(self::changes(...$ch), $nodes);
        $this->assertSame(['nodes' => [
            ['ref' => 'naaaaaaaa', 'parent' => -1, 'text' => 'Centre!'],
            ['ref' => 'nbaaaaaaa', 'parent' => 0, 'text' => 'First'],
            ['ref' => 'naaaaaaab', 'parent' => 0, 'text' => 'Second'],
            ['ref' => null, 'parent' => 0, 'text' => 'Third'],
            ['ref' => 'naaaaaaac', 'parent' => 1, 'text' => 'Leaf'],
            ['ref' => null, 'parent' => 3, 'text' => 'Deep'],
        ], 'understood' => ''], $tree(
            ['op' => 'edit', 'id' => $c, 'text' => 'Centre!'],
            ['op' => 'add', 'id' => 'n2', 'parent' => 'n1', 'text' => 'Deep'],
            ['op' => 'add', 'id' => 'n1', 'parent' => $c, 'text' => 'Third'],
            ['op' => 'move', 'id' => $l, 'parent' => $f],
        ), 'add under a new node, move a leaf; siblings keep their order');
        $this->assertSame(['nodes' => [['ref' => 'naaaaaaaa', 'parent' => -1, 'text' => 'Centre'], ['ref' => 'nbaaaaaaa', 'parent' => 0, 'text' => 'First']], 'understood' => ''],
            $tree(['op' => 'delete', 'id' => $s]), 'a delete takes the subtree');
        $this->assertSame(['nodes' => [['ref' => 'naaaaaaaa', 'parent' => -1, 'text' => 'Centre'], ['ref' => 'nbaaaaaaa', 'parent' => 0, 'text' => 'First'], ['ref' => 'naaaaaaac', 'parent' => 1, 'text' => 'Leaf']], 'understood' => ''],
            $tree(['op' => 'move', 'id' => $l, 'parent' => $f], ['op' => 'delete', 'id' => $s]), 'a child moved away first stays');
        $bad = [
            'delete the centre' => [['op' => 'delete', 'id' => $c]],
            'move the centre' => [['op' => 'move', 'id' => $c, 'parent' => $f]],
            'move into its own subtree' => [['op' => 'move', 'id' => $s, 'parent' => $l]],
            'unknown id' => [['op' => 'edit', 'id' => 'zz99', 'text' => 'x']],
            'unknown parent' => [['op' => 'add', 'id' => 'n1', 'parent' => 'zz99', 'text' => 'x']],
            'add under a deleted node' => [['op' => 'delete', 'id' => $s], ['op' => 'add', 'id' => 'n1', 'parent' => $l, 'text' => 'x']],
            'edit of a deleted node' => [['op' => 'delete', 'id' => $s], ['op' => 'edit', 'id' => $l, 'text' => 'x']],
            'edit to an empty text' => [['op' => 'edit', 'id' => $f, 'text' => '']],
            'new nodes in a circle' => [['op' => 'add', 'id' => 'n1', 'parent' => 'n2', 'text' => 'a'], ['op' => 'add', 'id' => 'n2', 'parent' => 'n1', 'text' => 'b']],
            'unknown op' => [['op' => 'connect', 'from' => $c, 'to' => $f]],
            'too many nodes' => array_map(static fn (int $i): array => ['op' => 'add', 'id' => 'n' . $i, 'parent' => $c, 'text' => 't'], range(1, 47)),
        ];
        foreach ($bad as $why => $ch) {
            $this->assertNull($tree(...$ch), $why);
        }
        $this->assertNotNull($tree(...array_map(static fn (int $i): array => ['op' => 'add', 'id' => 'n' . $i, 'parent' => $c, 'text' => 't'], range(1, 46))), '50 nodes');
        $this->assertNull(AiChange::tree('{"id":"' . $c . '","text":"Centre","children":[]}', $nodes), 'the old form, the whole tree');
    }


    public function testQuestionsAndUnderstood(): void {
        // job 364 AK5, AK7: a question back, an empty list, the "understood" sentence
        $this->assertSame(['question' => 'Wie soll „Antrag abgelehnt“ geteilt werden?', 'nothing' => false],
            AiChange::reply('```json' . "\n" . '{"question":" Wie soll „Antrag abgelehnt“ geteilt werden? "}' . "\n```"));
        $this->assertSame(['question' => null, 'nothing' => false], AiChange::reply('{"question":"x","changes":[{"op":"remove","node":"Ende"}]}'), 'changes win');
        $this->assertSame(['question' => 'x', 'nothing' => false], AiChange::reply('{"question":"x","changes":[]}'));
        $this->assertSame(['question' => null, 'nothing' => true], AiChange::reply('{"question":"  ","changes":[]}'));
        $this->assertSame(['question' => null, 'nothing' => false], AiChange::reply('{"question":"  "}'));
        $this->assertSame(300, mb_strlen((string)AiChange::reply('{"question":"' . str_repeat('ä', 400) . '"}')['question']));
        // a mind map by texts
        $nodes = AiChange::mindNodes(self::mind());
        $r = AiChange::tree('{"understood":"Mehr Ideen.","changes":[{"op":"add","id":"n1","parent":"centre","text":"Third"},{"op":"move","node":"Leaf","parent":"„First“"},{"op":"edit","node":"third","text":"Third!"},{"op":"delete","id":"Second"}]}', $nodes, $why);
        $this->assertNull($why);
        $this->assertSame(['nodes' => [['ref' => 'naaaaaaaa', 'parent' => -1, 'text' => 'Centre'], ['ref' => 'nbaaaaaaa', 'parent' => 0, 'text' => 'First'],
            ['ref' => null, 'parent' => 0, 'text' => 'Third!'], ['ref' => 'naaaaaaac', 'parent' => 1, 'text' => 'Leaf']], 'understood' => 'Mehr Ideen.'], $r);
        $this->assertNull(AiChange::tree(self::changes(['op' => 'edit', 'node' => 'Fourth', 'text' => 'x']), $nodes, $why));
        $this->assertSame('"Fourth" fits no node; nodes are: "Centre", "First", "Second", "Leaf"', $why);
        $this->assertNull(AiChange::tree(self::changes(['op' => 'delete', 'node' => 'Centre']), $nodes, $why), 'the centre by its text');
        $p = AiChange::treePrompt($nodes, 'x', 'de');
        foreach (['"node":"..."', '"understood"', '"question"', 'in German'] as $want) {
            $this->assertStringContainsString($want, $p);
        }
        $this->assertStringContainsString('in English', AiChange::treePrompt($nodes, 'x'));
    }
}
