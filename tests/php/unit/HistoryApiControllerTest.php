<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Tests\Unit;

use OCA\Knorke\Controller\HistoryApiController;
use OCA\Knorke\Exception\HttpError;
use OCA\Knorke\Service\Access;
use OCA\Knorke\Service\AccessResult;
use OCA\Knorke\Service\Epoch;
use OCA\Knorke\Service\Principal;
use OCA\Knorke\Service\Role;
use OCA\Knorke\Tests\Support\EpochStub;
use OCA\Knorke\Tests\Support\Fake;
use OCA\Knorke\Tests\Support\HistoryHarness;
use OCA\Knorke\Service\Limits;
use OCP\IAppConfig;
use OCP\IRequest;
use OCP\IUser;
use OCP\IUserSession;
use OCP\Security\RateLimiting\ILimiter;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use PHPUnit\Framework\TestCase;
use Psr\Log\LoggerInterface;

/**
 * Routes 66–70 (factory job 287): the rights check comes first (a stranger
 * 404 before the history is read), then the moderation right (403), then
 * the state (404 for an unknown one).
 */
final class HistoryApiControllerTest extends TestCase {
    private HistoryHarness $h;
    private int $board;
    /** @var Principal|null null = no access */
    private ?Principal $who = null;
    /** @var array<string, int> calls per limiter id */
    private array $budget = [];
    /** @var array<string, int> the limit per id (missing: never exceeded) */
    private array $caps = [];

    protected function setUp(): void {
        $this->h = new HistoryHarness();
        $this->board = $this->h->sql->addBoard('alice', 'Retro', 3);
        $this->h->item($this->board, '01JV0000000000000000000001', 'sticky', ['text' => 'One']);
    }

    /** @return array{0: int, 1: mixed} */
    private function call(string $action, array $params = []): array {
        $url = ['_route' => 'knorke.historyApi.' . $action, 'id' => (string)$this->board];
        $all = array_merge($params, $url);
        $request = Fake::of(IRequest::class, [
            'getHeader' => fn (string $name): string => strtolower($name) === 'content-length' ? '42' : '',
            'getParams' => fn (): array => $all,
            'getParam' => fn (string $key, $default = null) => $all[$key] ?? $default,
        ], ['urlParams' => $url]);
        $who = $this->who;
        $access = new class($who) extends Access {
            public function __construct(private ?Principal $who) {
            }

            public function forUser(int $board, bool $full = false): AccessResult {
                return $this->who === null ? throw new HttpError(404, 'not_found') : new AccessResult($this->who, null, 0);
            }
        };
        $user = Fake::of(IUser::class, ['getUID' => fn (): string => $who?->uid ?? 'x']);
        $session = Fake::of(IUserSession::class, ['getUser' => fn (): ?IUser => $user]);
        $limiter = Fake::of(ILimiter::class, ['registerUserRequest' => function (string $id, int $limit, int $period, IUser $u): void {
            $this->budget[$id] = ($this->budget[$id] ?? 0) + 1;
            if (isset($this->caps[$id]) && $this->budget[$id] > $this->caps[$id]) {
                throw new class extends \Exception implements IRateLimitExceededException {
                };
            }
        }]);
        $limits = new Limits(Fake::of(IAppConfig::class, ['getValueInt' => fn (string $a, string $k, int $d = 0, ?bool $l = false): int => $d]));
        $c = new HistoryApiController($request, Fake::of(LoggerInterface::class), $access, $this->h->history, (new EpochStub())->epoch(), $session, $limiter, $limits);
        $r = match ($action) {
            'index' => $c->index($this->board),
            'create' => $c->create($this->board),
            'show' => $c->show($this->board),
            'destroy' => $c->destroy($this->board),
            'restore' => $c->restore($this->board),
        };
        return [$r->getStatus(), $r instanceof \OCA\Knorke\Http\RawJsonResponse ? json_decode($r->render(), true) : $r->getData()];
    }

    public function testRightsOrderAndAnswers(): void {
        $this->who = HistoryHarness::owner();
        [$st, $made] = $this->call('create', ['name' => 'after workshop']);
        $this->assertSame(200, $st);
        $sid = $made['state']['id'];
        $this->assertSame(200, $this->call('index')[0]);
        [$st, $snap] = $this->call('show', ['s' => $sid]);
        $this->assertSame(200, $st);
        $this->assertSame('view', $snap['me']['role']);
        $this->assertSame(404, $this->call('show', ['s' => '999999999999999'])[0]);
        $this->assertSame(400, $this->call('show', ['s' => $sid, 'x' => '1'])[0], 'unknown query parameter');

        $this->who = null;
        foreach (['index' => [], 'create' => ['name' => 'x'], 'show' => ['s' => $sid], 'destroy' => ['s' => $sid], 'restore' => ['s' => $sid, 'title' => 'C']] as $a => $p) {
            $this->assertSame([404, 'not_found'], [$this->call($a, $p)[0], $this->call($a, $p)[1]['error'] ?? null], 'stranger ' . $a);
        }
        $this->who = new Principal('u:dan', Role::Edit, 'Dan', str_repeat('d', 16), false, 'dan', 'share');
        foreach (['index' => [], 'create' => ['name' => 'x'], 'show' => ['s' => $sid], 'destroy' => ['s' => $sid], 'restore' => ['s' => $sid, 'title' => 'C']] as $a => $p) {
            $this->assertSame(403, $this->call($a, $p)[0], 'editor ' . $a);
        }
        $this->who = HistoryHarness::owner();
        [$st, $out] = $this->call('restore', ['s' => $sid, 'title' => 'Retro (state 02.11. 14:00)']);
        $this->assertSame(200, $st);
        $this->assertIsInt($out['board']);
    }

    public function testBudgets(): void {
        $this->who = HistoryHarness::owner();
        $sid = $this->call('create', ['name' => 'a'])[1]['state']['id'];
        $this->assertSame(['knorke-history' => 1], $this->budget, 'saving counts against knorke-history');
        $this->call('restore', ['s' => $sid, 'title' => 'C']);
        $this->assertSame(1, $this->budget['knorke-create'] ?? 0, 'restore counts against knorke-create (route 5)');
        $this->caps = ['knorke-history' => 1, 'knorke-create' => 1];
        $this->assertSame([429, 'rate_limited'], [$this->call('create', ['name' => 'b'])[0], $this->call('create', ['name' => 'b'])[1]['error'] ?? null]);
        $this->assertSame(429, $this->call('destroy', ['s' => $sid])[0]);
        $this->assertSame(429, $this->call('restore', ['s' => $sid, 'title' => 'C'])[0]);
        $this->assertCount(1, array_filter($this->h->history->listFor($this->who, $this->board), static fn (array $s): bool => $s['kind'] === 'named'), 'nothing written over the budget');
        // an editor gets 403 before any budget is spent
        $this->budget = [];
        $this->who = new Principal('u:dan', Role::Edit, 'Dan', str_repeat('d', 16), false, 'dan', 'share');
        $this->assertSame(403, $this->call('restore', ['s' => $sid, 'title' => 'C'])[0]);
        $this->assertSame([], $this->budget);
    }
}
