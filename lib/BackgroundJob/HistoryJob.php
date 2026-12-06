<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\BackgroundJob;

use OCA\Knorke\AppInfo\Application;
use OCA\Knorke\Service\HistoryStore;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\QueuedJob;
use Psr\Log\LoggerInterface;

/**
 * One automatic board history state (factory job 287): queued by
 * HistoryTrigger after a write, argument {"board": 7}; HistoryStore::
 * autoCapture writes a state only when the board changed since the newest
 * one and that one is old enough, then prunes. Added at runtime
 * (IJobList::add, like ShareNotifyJob): not in info.xml. A QueuedJob runs
 * once; a failure is logged.
 */
class HistoryJob extends QueuedJob {
    public function __construct(
        ITimeFactory $time,
        private HistoryStore $history,
        private LoggerInterface $logger,
    ) {
        parent::__construct($time);
    }

    protected function run($argument): void {
        $board = is_array($argument) && is_int($argument['board'] ?? null) ? $argument['board'] : 0;
        if ($board <= 0) {
            return;
        }
        try {
            $this->history->autoCapture($board, $this->time->getTime() * 1000);
        } catch (\Throwable $e) {
            $this->logger->warning('Knorke: board history state failed', ['exception' => $e, 'app' => Application::APP_ID, 'board' => $board]);
        }
    }
}
