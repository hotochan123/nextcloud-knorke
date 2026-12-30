<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\BackgroundJob;

use OCA\Knorke\AppInfo\Application;
use OCA\Knorke\Service\HistoryStore;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\IJobList;
use OCP\BackgroundJob\QueuedJob;
use Psr\Log\LoggerInterface;

/**
 * Takes deleted accounts out of the saved board history states
 * (HistoryStore::forgetPending), BUDGET seconds at a time: while boards are
 * left it queues itself again. Added at runtime (IJobList::add, like
 * HistoryJob) by HistoryStore::forgetAccount and, while something waits, by
 * the daily CleanupJob.
 */
class HistoryForgetJob extends QueuedJob {
    public const BUDGET = 20;

    public function __construct(
        ITimeFactory $time,
        private HistoryStore $history,
        private LoggerInterface $logger,
        private IJobList $jobs,
    ) {
        parent::__construct($time);
    }

    protected function run($argument): void {
        $end = $this->time->getTime() + self::BUDGET;
        try {
            if ($this->history->forgetPending(fn (): bool => $this->time->getTime() < $end)) {
                $this->jobs->add(self::class);
            }
        } catch (\Throwable $e) {
            $this->logger->warning('Knorke: taking a deleted account out of the board history failed', ['exception' => $e, 'app' => Application::APP_ID]);
        }
    }
}
