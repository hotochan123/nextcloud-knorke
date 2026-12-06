<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Controller;

use OCA\Knorke\AppInfo\Application;
use OCA\Knorke\Exception\HttpError;
use OCA\Knorke\Http\JsonBody;
use OCA\Knorke\Service\Access;
use OCA\Knorke\Service\Epoch;
use OCA\Knorke\Service\HistoryStore;
use OCA\Knorke\Service\Limits;
use OCP\AppFramework\Controller;
use OCP\AppFramework\Http\Attribute\NoAdminRequired;
use OCP\AppFramework\Http\Response;
use OCP\IRequest;
use OCP\IUserSession;
use OCP\Security\RateLimiting\ILimiter;
use OCP\Security\RateLimiting\IRateLimitExceededException;
use Psr\Log\LoggerInterface;

/**
 * Board history for signed-in accounts (factory job 287, routes 67–71).
 * CSRF stays on; guests have no route here. Order: the body gate
 * (JsonBody), the rights check (Access::forUser: a stranger and an unknown
 * board 404), then HistoryStore (403 forbidden without the moderation
 * right, 404 for an unknown state, 400, 409, 429).
 *
 *  67 GET    /api/v1/boards/{id}/history                  → {states: [{id, at, kind, name, sketch}]}
 *  68 POST   /api/v1/boards/{id}/history          {name}  → {state}
 *  69 GET    /api/v1/boards/{id}/history/state?s=<sid>    → the state as a snapshot (role view)
 *  70 DELETE /api/v1/boards/{id}/history?s=<sid>          → {deleted: true} (named states only)
 *  71 POST   /api/v1/boards/{id}/history/restore  {s, title} → {board: <new id>}
 *
 * Budgets (after the rights check, before any write; 429 rate_limited):
 * restore counts against knorke-create like route 5 (it makes a board),
 * saving and deleting a named state against knorke-history (HISTORY_LIMIT
 * per HISTORY_PERIOD s and account): each save reads the whole board.
 */
final class HistoryApiController extends Controller {
    use ApiResponses;

    public const HISTORY_LIMIT = 30;
    public const HISTORY_PERIOD = 600;

    public function __construct(
        IRequest $request,
        private LoggerInterface $logger,
        private Access $access,
        private HistoryStore $history,
        private Epoch $epoch,
        private IUserSession $userSession,
        private ILimiter $limiter,
        private Limits $limits,
    ) {
        parent::__construct(Application::APP_ID, $request);
    }

    /** Route 67. */
    #[NoAdminRequired]
    public function index(int $id): Response {
        return $this->run(function () use ($id): Response {
            JsonBody::guardRoute($this->request);
            $a = $this->access->forUser($id);
            return $this->json(['states' => $this->history->listFor($a->principal, $id)]);
        });
    }

    /** Route 68. */
    #[NoAdminRequired]
    public function create(int $id): Response {
        return $this->run(function () use ($id): Response {
            $body = JsonBody::read($this->request, ['name']);
            $a = $this->access->forUser($id);
            HistoryStore::requireModerator($a->principal);
            $this->budget('knorke-history', self::HISTORY_LIMIT, self::HISTORY_PERIOD);
            return $this->json(['state' => $this->history->createNamed($a->principal, $id, $body['name'] ?? null, self::nowMs())]);
        });
    }

    /** Route 69. */
    #[NoAdminRequired]
    public function show(int $id): Response {
        return $this->run(function () use ($id): Response {
            $q = JsonBody::query($this->request, ['s']);
            $a = $this->access->forUser($id);
            return $this->raw($this->history->showJson($a->principal, $id, $q['s'] ?? null, $this->epoch->current(), self::nowMs()));
        });
    }

    /** Route 70. */
    #[NoAdminRequired]
    public function destroy(int $id): Response {
        return $this->run(function () use ($id): Response {
            $q = JsonBody::query($this->request, ['s']);
            $a = $this->access->forUser($id);
            HistoryStore::requireModerator($a->principal);
            $this->budget('knorke-history', self::HISTORY_LIMIT, self::HISTORY_PERIOD);
            $this->history->deleteNamed($a->principal, $id, $q['s'] ?? null);
            return $this->json(['deleted' => true]);
        });
    }

    /** Route 71. */
    #[NoAdminRequired]
    public function restore(int $id): Response {
        return $this->run(function () use ($id): Response {
            $body = JsonBody::read($this->request, ['s', 'title']);
            $a = $this->access->forUser($id);
            HistoryStore::requireModerator($a->principal);
            $this->budget('knorke-create', $this->limits->createPer10Min(), 600);
            return $this->json(['board' => $this->history->restore($a->principal, $id, $body['s'] ?? null, $body['title'] ?? null, self::nowMs())]);
        });
    }

    /** @throws HttpError 429 rate_limited */
    private function budget(string $id, int $limit, int $period): void {
        $user = $this->userSession->getUser() ?? throw new HttpError(401, 'not_logged_in');
        try {
            $this->limiter->registerUserRequest($id, $limit, $period, $user);
        } catch (IRateLimitExceededException) {
            throw new HttpError(429, 'rate_limited');
        }
    }
}
