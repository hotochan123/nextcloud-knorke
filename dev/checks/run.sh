#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 hotochan123
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# One run of a slow factory check (factory.json "integration" and "e2e"; factory/checks.mjs of nc-factory decides
# which runs there are, starts several of them at once and tries a red one again): a throwaway dev stack of its own,
# the tests against it, and nothing left afterwards.
#
#   dev/checks/run.sh integration   PHPUnit integration (tests/php/run.sh) and the HTTP contract (dev/sim) on one
#                                   Nextcloud and one database; "FAIL <case>: <why>" per red case, last line
#                                   "Integration <image> <db>: phpunit <n> tests <ok|red>, contract <a>/<b>/<c>"
#                                   (ok/red/skipped cases)
#   dev/checks/run.sh e2e           the browser cases of KD_E2E_ONLY (comma list of names from dev/e2e/cases.mjs,
#                                   empty = all): "ok <case> (12 s)" or "FAIL <case>: <why>" per case, last line
#                                   "E2E <n> ok, <n> red, <n> skipped" (dev/e2e/run.mjs --cases)
#
# Environment (the axes of factory.json): KD_NC_IMAGE, KD_DB, KD_MYSQL_UTF8MB4 as for dev/up.sh; KD_E2E_ONLY.
#
# A run of its own: it takes the first free slot i of 40 under an exclusive lock in $KD_CHECKS_LOCK_DIR (default
# /tmp/knorke-checks, shared by every copy of the repo on this host) and with it the namespace ckaa … ckbn, the port
# 18700 + i and the subnets 10.213.i.0/25 and 10.213.i.128/25 (KD_SUBNETS: Docker's address pools on this host are
# nearly used up). What a killed run left of that namespace goes first. On every exit, also INT and TERM, the
# containers, networks, volumes, dev/.state/<ns> and the output folders of the namespace are removed; the reports and
# screenshots of a red run move to $KD_CHECKS_LOCK_DIR/red/ (the path is printed; older than 7 days they go).
# Exit: 0 green, 1 a red case, 2 the stack did not come up or a precondition is missing.
set -euo pipefail

unset KD_NS
# shellcheck source=dev/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"

MODE="${1:-}"
case "$MODE" in integration|e2e) ;; *) echo "usage: dev/checks/run.sh integration|e2e" >&2; exit 2 ;; esac
say() { echo "[checks $MODE $(date +%T)] $*" >&2; }
[ -f "$ROOT/js/knorke-main.mjs" ] || { say "js/knorke-main.mjs fehlt – erst npm run build"; exit 2; }

LOCKS="${KD_CHECKS_LOCK_DIR:-/tmp/knorke-checks}"
SLOTS=40
mkdir -p "$LOCKS/red"
if [ "$MODE" = e2e ] && [ ! -f "$ROOT/dev/e2e/node_modules/playwright/package.json" ]; then
    # several runs start at once in a fresh worktree: one installs, the others wait
    exec 6>"$LOCKS/npm.lock"
    flock 6
    if [ ! -f "$ROOT/dev/e2e/node_modules/playwright/package.json" ]; then
        (cd "$ROOT/dev/e2e" && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --silent) >&2 || { say "npm ci in dev/e2e fehlgeschlagen"; exit 2; }
    fi
    exec 6>&-
fi

# --- a slot of its own ---------------------------------------------------------
letters=abcdefghijklmnopqrstuvwxyz
RUN_NS=""
for ((i = 0; i < SLOTS; i++)); do
    exec 5>"$LOCKS/$i.lock"
    if flock -n 5; then
        RUN_NS="ck${letters:i/26:1}${letters:i%26:1}"
        PORT=$((18700 + i))
        SUBNETS="10.213.$i.0/25 10.213.$i.128/25"
        break
    fi
    exec 5>&-
done
[ -n "$RUN_NS" ] || { say "alle $SLOTS Plätze belegt ($LOCKS)"; exit 2; }
export KD_NS="$RUN_NS"
OUT_E2E="$ROOT/dev/e2e/out/$RUN_NS"
OUT_SIM="$ROOT/dev/sim/out/$RUN_NS"
LOG="$(mktemp)"

# --- run a step so that a signal is answered at once, clean up on every exit ------
CHILD=""
STOP=""
# step CMD…: runs it in the background and waits (bash runs a trap only between foreground commands). Its exit code.
# The slot's lock (fd 5) stays with this script alone. In a session of its own: a signal to the process group of this
# script does not reach the step, cleanup ends it in order.
step() {
    local rc=0
    [ -z "$STOP" ] || return 130
    setsid "$@" 5>&- &
    CHILD=$!
    wait "$CHILD" || rc=$?
    CHILD=""
    return "$rc"
}
cleanup() {
    local rc=$?
    trap '' INT TERM HUP
    trap - EXIT
    if [ -n "$CHILD" ]; then
        # A step was cut off. It ends itself after its running docker command (Docker finishes a "docker run" whose
        # client was killed all the same, seconds later, behind the back of down.sh). Its containers go at once: that
        # ends a running test, and the factory waits only 20 s after a SIGTERM.
        kill -TERM "$CHILD" 2>/dev/null || true
        for _ in $(seq 40); do
            docker ps -aq --filter "label=knorke=dev-$RUN_NS" 2>/dev/null | xargs -r -P 8 -n 1 docker rm -fv >>"$LOG" 2>&1 5>&- || true
            kill -0 "$CHILD" 2>/dev/null || break
            sleep 0.3
        done
        kill -KILL "$CHILD" 2>/dev/null || true
    fi
    "$ROOT/dev/down.sh" >>"$LOG" 2>&1 5>&- || say "Reste von $RUN_NS, siehe docker ps -a --filter name=knorke-dev-$RUN_NS-"
    if [ "$rc" = 1 ]; then
        local keep
        keep="$LOCKS/red/$(date +%Y%m%d-%H%M%S)-$MODE-$RUN_NS"
        mkdir -p "$keep"
        for d in "$OUT_E2E" "$OUT_SIM"; do [ ! -d "$d" ] || cp -a "$d/." "$keep/"; done
        rm -rf "${keep:?}/bridge"
        say "Berichte und Bilder: $keep"
    fi
    rm -rf "${OUT_E2E:?}" "${OUT_SIM:?}" "${ROOT:?}/dev/.state/${RUN_NS:?}"
    rm -f "$LOG" "$LOG.unit" "$LOG.contract"
    find "$LOCKS/red" -mindepth 1 -maxdepth 1 -mtime +7 -exec rm -rf {} + 2>/dev/null || true
    exit "$rc"
}
trap cleanup EXIT
trap 'STOP=1; exit 130' INT TERM HUP

# --- the stack -----------------------------------------------------------------
IMAGE="${KD_NC_IMAGE:-nextcloud:34-apache}"
DB_NAME="${KD_DB:-pgsql}$([ "${KD_MYSQL_UTF8MB4:-1}" = 1 ] || echo -utf8mb3)"
"$ROOT/dev/down.sh" >>"$LOG" 2>&1 5>&- || true
say "$RUN_NS: $IMAGE, $DB_NAME, Port $PORT"
export KD_PORT="$PORT" KD_SUBNETS="$SUBNETS"
step "$ROOT/dev/up.sh" >>"$LOG" 2>&1 || { tail -n 25 "$LOG" >&2; say "der Stack $RUN_NS startet nicht"; exit 2; }
say "Stack läuft"

# --- the tests -------------------------------------------------------------------
if [ "$MODE" = e2e ]; then
    ONLY="${KD_E2E_ONLY:-$(node "$ROOT/dev/e2e/cases.mjs" | paste -sd, -)}"
    # the factory's lanes limit how many run at once; each browser may use every CPU
    RC=0
    KD_E2E_CPUSET="${KD_E2E_CPUSET:-0-$(($(nproc) - 1))}" step "$ROOT/dev/e2e/run.sh" --cases "$ONLY" || RC=$?
    case "$RC" in 0|1) exit "$RC" ;; *) say "der Browserlauf endete mit $RC"; exit 2 ;; esac
fi

UNIT_RC=0
step "$ROOT/tests/php/run.sh" integration --colors=never >"$LOG.unit" 2>&1 || UNIT_RC=$?
CON_RC=0
step "$ROOT/dev/sim/run.sh" contract >"$LOG.contract" 2>&1 || CON_RC=$?
CON="$OUT_SIM/contract.json"
# the output of a red part, then one line per red case, then the counts
[ "$UNIT_RC" = 0 ] || tail -n 60 "$LOG.unit"
[ "$CON_RC" = 0 ] || [ -f "$CON" ] || tail -n 40 "$LOG.contract"
awk '/^[0-9]+\) /{ name = $2; getline why; print "FAIL phpunit/" name ": " why }' "$LOG.unit"
[ ! -f "$CON" ] || jq -r '.cases[] | select((.green | not) and (.skipped | not))
    | "FAIL contract/\(.id): \((.failed + (if .error then [.error] else [] end)) | join("; ") | gsub("\n"; " ") | .[0:600])"' "$CON"
TESTS="$(sed -nE 's/^(OK \(|Tests: )([0-9]+).*/\2/p' "$LOG.unit" | tail -n 1)"
CASES="$([ ! -f "$CON" ] || jq -r '"\(.green)/\(.red)/\(.skipped)"' "$CON")"
echo "Integration $IMAGE $DB_NAME: phpunit ${TESTS:-0} tests $([ "$UNIT_RC" = 0 ] && echo ok || echo red), contract ${CASES:-abgebrochen}"
# 2 = a part never ran (no tests counted, no contract report)
[ -n "$TESTS" ] && [ -n "$CASES" ] || exit 2
[ "$UNIT_RC" = 0 ] && [ "$CON_RC" = 0 ] || exit 1
