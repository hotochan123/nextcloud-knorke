#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 hotochan123
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# The layout check of the reference boards (factory job 637): E127 (dev/e2e/scenarios/refboards.mjs) on the boards of
# dev/e2e/fixtures/refboards.json, in a throwaway dev stack of its own. factory.json runs it in every job's checks
# (factory/checks.sh knows no slot, so it never uses the slot's stack faca or facb):
#   - takes the first free namespace of refa (port 18624) and refb (18625) under an exclusive lock in
#     $KD_REF_LOCK_DIR (default /tmp/knorke-refboards, shared by every copy of the repo on this host), else waits for
#     refa up to KD_REF_LOCK_WAIT seconds (default 1800); two checks at once get two namespaces
#   - removes what a killed run left of that namespace (dev/down.sh: only knorke-dev-<ns>-*), starts its stack
#     (dev/up.sh), runs `dev/e2e/run.sh --only E127` and removes the stack again on every exit (trap)
#   - prints "refboards: E127 <green|red>, <n> checks, <k> red" (factory.json counts) and exits with E127's code
# Never try (18590), never faca/facb, never .deploy/.
#
# Usage: dev/refboards/run.sh [--shots <dir>] [--base <ref>]
#   --shots <dir>  also copies the screenshots (out/<ns>/refboards/*.png) to <dir>/branch/
#   --base <ref>   with --shots: builds <ref> (e.g. main) in a throwaway worktree under ${TMPDIR:-/tmp} (outside the
#                  repo: its tests scan the tree), runs E127 against
#                  it in the same namespace for its screenshots only (<dir>/main/; its checks do not count) and
#                  removes the worktree; the review compares the two folders (factory/CONTEXT.md, Look and use)
# Exit: E127's (0 green, 1 red), 2 when a precondition is missing (no js/ build, no dev/e2e/node_modules that npm ci
# could install, no free namespace, a stack that would not start).
set -euo pipefail

# its own namespaces (refa, refb), like the scripts of CROSS_NS in dev/selftest/guard.test.mjs: no KD_NS from outside
unset KD_NS
# shellcheck source=dev/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
SHOTS=""
BASE=""
while [ $# -gt 0 ]; do
	case "$1" in
		--shots) SHOTS="${2:?--shots <dir>}"; shift 2 ;;
		--base) BASE="${2:?--base <ref>}"; shift 2 ;;
		*) echo "refboards: unknown argument $1" >&2; exit 2 ;;
	esac
done
[ -z "$BASE" ] || [ -n "$SHOTS" ] || { echo "refboards: --base needs --shots" >&2; exit 2; }
say() { echo "[refboards $(date +%T)] $*" >&2; }

[ -f "$ROOT/js/knorke-main.mjs" ] || { echo "refboards: js/knorke-main.mjs fehlt – erst npm run build" >&2; exit 2; }
if [ ! -d "$ROOT/dev/e2e/node_modules/playwright" ]; then
	say "dev/e2e/node_modules fehlt: npm ci"
	(cd "$ROOT/dev/e2e" && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --silent) >&2 || { echo "refboards: npm ci in dev/e2e fehlgeschlagen" >&2; exit 2; }
fi

# a namespace of its own: refa or refb, whichever lock is free
LOCKS="${KD_REF_LOCK_DIR:-/tmp/knorke-refboards}"
mkdir -p "$LOCKS"
NS=""
for cand in refa:18624 refb:18625; do
	exec {fd}>"$LOCKS/${cand%%:*}.lock"
	if flock -n "$fd"; then
		NS="${cand%%:*}"
		PORT="${cand##*:}"
		break
	fi
	exec {fd}>&-
done
if [ -z "$NS" ]; then
	say "refa und refb belegt: warte auf refa"
	exec {fd}>"$LOCKS/refa.lock"
	flock -w "${KD_REF_LOCK_WAIT:-1800}" "$fd" || { echo "refboards: kein Namensraum frei" >&2; exit 2; }
	NS=refa
	PORT=18624
fi
export KD_NS="$NS"
LOG="$(mktemp)"
BASE_WT=""
cleanup() {
	KD_NS="$NS" "$ROOT/dev/down.sh" >>"$LOG" 2>&1 || say "down.sh $NS: Reste, siehe docker ps --filter name=knorke-dev-$NS-"
	if [ -n "$BASE_WT" ] && [ -d "$BASE_WT" ]; then git -C "$ROOT" worktree remove --force "$BASE_WT" >/dev/null 2>&1 || true; fi
	rm -f "$LOG"
}
trap cleanup EXIT

up() { # up <app dir>
	KD_NS="$NS" "$ROOT/dev/down.sh" >>"$LOG" 2>&1 || true
	if ! KD_NS="$NS" KD_PORT="$PORT" KD_APP_DIR="$1" "$ROOT/dev/up.sh" >>"$LOG" 2>&1; then
		tail -n 20 "$LOG" >&2
		echo "refboards: der Stack $NS startet nicht" >&2
		exit 2
	fi
}

say "Namensraum $NS (Port $PORT): Stack hoch"
up "$ROOT"
say "E127"
set +e
KD_NS="$NS" "$ROOT/dev/e2e/run.sh" --only E127 >>"$LOG" 2>&1
RC=$?
set -e
REPORT="$ROOT/dev/e2e/out/$NS/report.json"
read -r N RED < <(node -e '
const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))
// dev/e2e/run.mjs: results[] with ok (the green checks) and failed (the red ones); an abort without a red check is one
const rs = r.results ?? []
const red = rs.reduce((n, x) => n + (x.failed?.length ?? 0) + (x.error && !(x.failed?.length) ? 1 : 0), 0)
console.log(rs.reduce((n, x) => n + (x.ok ?? 0), 0) + red, red)
' "$REPORT" 2>/dev/null || echo "0 0")
if [ "$RC" -ne 0 ]; then
	# the red checks with their details for checks.md
	grep -E "FEHLER|FEHLGESCHLAGEN" "$LOG" | head -n 40 >&2 || tail -n 40 "$LOG" >&2
fi
if [ -n "$SHOTS" ]; then
	mkdir -p "$SHOTS/branch"
	cp "$ROOT/dev/e2e/out/$NS/refboards/"*.png "$SHOTS/branch/" 2>/dev/null || say "keine Screenshots des Branches"
fi
if [ -n "$BASE" ]; then
	BASE_WT="$(mktemp -d "${TMPDIR:-/tmp}/knorke-refboards-base-$NS.XXXXXX")"
	rmdir "$BASE_WT"
	say "$BASE bauen ($BASE_WT)"
	git -C "$ROOT" worktree add --detach "$BASE_WT" "$BASE" >>"$LOG" 2>&1
	ln -s "$ROOT/node_modules" "$BASE_WT/node_modules"
	(cd "$BASE_WT" && node node_modules/vite/bin/vite.js --mode production build) >>"$LOG" 2>&1 || { tail -n 20 "$LOG" >&2; echo "refboards: $BASE baut nicht" >&2; exit 2; }
	up "$BASE_WT"
	say "E127 gegen $BASE (nur Screenshots)"
	KD_NS="$NS" "$ROOT/dev/e2e/run.sh" --only E127 >>"$LOG" 2>&1 || true
	mkdir -p "$SHOTS/main"
	cp "$ROOT/dev/e2e/out/$NS/refboards/"*.png "$SHOTS/main/" 2>/dev/null || say "keine Screenshots von $BASE"
fi
if [ "$RC" -eq 0 ]; then
	echo "refboards: E127 green, $N checks, $RED red"
else
	echo "refboards: E127 red, $N checks, $RED red"
fi
exit "$RC"
