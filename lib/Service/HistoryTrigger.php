<?php

// SPDX-FileCopyrightText: 2026 hotochan123
// SPDX-License-Identifier: AGPL-3.0-or-later

declare(strict_types=1);

namespace OCA\Knorke\Service;

use OCA\Knorke\AppInfo\Application;
use OCA\Knorke\BackgroundJob\HistoryJob;
use OCP\BackgroundJob\IJobList;
use OCP\ICache;
use OCP\ICacheFactory;
use Psr\Log\LoggerInterface;

/**
 * The trigger of automatic board history states (factory job 287): after a
 * COMMIT that raised the board rev (SyncService::applyOps, MetaService::write,
 * CommentService, VoteService) changed() queues one HistoryJob {board} at most once per TTL per board;
 * the job looks again by itself after a state (HistoryStore::nextAuto), so
 * the changes the mark swallows still reach one. TTL is therefore shorter
 * than HistoryStore::AUTO_GAP_MS: the job's last look comes after the mark
 * of every change it has seen is gone.
 * The mark hq:<board> lives in the local memory cache (APCu: per server, so a
 * cluster may queue once per server and hour; the distributed cache keeps only
 * the two key spaces of SPEC-M1 §5.1);
 * without either, IJobList::add itself adds an equal job only once (one
 * query per write). The job is added at runtime, so info.xml stays as it is
 * (no version jump). A failure is logged, the write's answer never changes.
 */
class HistoryTrigger {
    public const TTL = 50 * 60;

    private ?ICache $cache = null;

    public function __construct(
        ICacheFactory $caches,
        private IJobList $jobs,
        private LoggerInterface $logger,
    ) {
        try {
            if ($caches->isLocalCacheAvailable()) {
                $this->cache = $caches->createLocal('knorke-history/');
            }
        } catch (\Throwable) {
            $this->cache = null;
        }
    }

    public function changed(int $board): void {
        try {
            if ($this->cache !== null) {
                if ($this->cache->get('hq:' . $board) !== null) {
                    return;
                }
                $this->cache->set('hq:' . $board, 1, self::TTL);
            }
            $this->jobs->add(HistoryJob::class, ['board' => $board]);
        } catch (\Throwable $e) {
            $this->logger->warning('Knorke: board history job not queued', ['exception' => $e, 'app' => Application::APP_ID, 'board' => $board]);
        }
    }
}
