#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 hotochan123
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# The background worker of a stack (user decision 2026-11-06, for the AI
# features of the apps on try): a container knorke-dev-<ns>-worker next to the
# Nextcloud one, same image, same /var/www/html (--volumes-from), that runs
#   occ taskprocessing:worker -t 300   AI tasks in seconds instead of waiting
#                                      for cron (like nextcloud-ai-worker in prod)
#   cron.php                           after each 5-minute worker round: the
#                                      stack is in cron mode (dev/up.sh §5), but
#                                      nothing else runs cron.php
# in a loop. --restart unless-stopped: it comes back after a reboot or a crash,
# and stays down when the user stops the stack's containers. Replaces a worker
# that is there already (plain rm -f: never -v, the volume is the Nextcloud's).
# Its label is the stack's, so dev/down.sh removes it with the rest.
#
# dev/up.sh calls it for KD_NS=try (KD_WORKER=1 for other stacks, 0 to skip).
# By hand for a running stack: KD_FORCE=1 KD_NS=try dev/worker.sh
set -euo pipefail

# shellcheck source=dev/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

WORKER="knorke-dev-$NS-worker"
require_running
assert_own "$WORKER"
if container_exists "$WORKER"; then
    log "alten Worker $WORKER ersetzen"
    docker rm -f "$WORKER" >/dev/null
fi
IMAGE="$(docker container inspect -f '{{.Config.Image}}' "$NC")"
FRONT="$(env_front_net)"
BACKNET="$(env_back_net)"
# a pre-R5 env.json names no back network; the stack may still have one (the database is there)
[ -n "$BACKNET" ] || ! network_exists "$BACK" || BACKNET="$BACK"
# Redis settings come from the environment in the image's redis.config.php;
# they pass from the Nextcloud container without touching a file.
docker create --name "$WORKER" --label "$LABEL" --network "$FRONT" --restart unless-stopped \
    -u www-data --volumes-from "$NC" -w /var/www/html \
    --env-file <(docker container inspect -f '{{range .Config.Env}}{{println .}}{{end}}' "$NC" | grep -E '^REDIS_HOST(_PORT|_PASSWORD)?=') \
    --entrypoint sh "$IMAGE" \
    -c 'while :; do php occ taskprocessing:worker -t 300 -q; php -f cron.php; sleep 1; done' >/dev/null
[ -z "$BACKNET" ] || [ "$BACKNET" = "$FRONT" ] || docker network connect "$BACKNET" "$WORKER"
docker start "$WORKER" >/dev/null
sleep 3
container_running "$WORKER" || { docker logs --tail 20 "$WORKER" >&2 || true; die "$WORKER läuft nicht"; }
log "Worker $WORKER läuft (KI-Aufgaben sofort, Cron alle ~5 min)"
