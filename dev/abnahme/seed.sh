#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 hotochan123
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# The acceptance data set of Knorke (factory job 691; nc-factory factory/RULES.md "Acceptance run before every
# release"): loads a data set as on a real server into the RUNNING dev stack of one namespace. factory.json
# "abnahme.seed" names this script; see dev/abnahme/README.md.
#
#   dev/abnahme/seed.sh <ns>        e.g. dev/abnahme/seed.sh faca (stack knorke-dev-faca-*, started with dev/up.sh)
#
# Idempotent (a second run builds nothing twice and ends with the same figures), ≈ 1–3 min. Starts and stops no
# stack; touches only knorke-dev-<ns>-*. A protected namespace (try) is refused like every dev script (dev/lib.sh).
# Exit: 0 done (figures and pages on stdout), 1 a step failed, 2 no such stack or bad arguments.
set -euo pipefail

NS_ARG="${1:-}"
[[ "$NS_ARG" =~ ^[a-z]{1,8}$ ]] || { echo "usage: dev/abnahme/seed.sh <ns> (namespace of a running dev stack)" >&2; exit 2; }
export KD_NS="$NS_ARG"
# shellcheck source=dev/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/../lib.sh"
[ -f "$ROOT/dev/.state/$NS/env.json" ] || { echo "abnahme seed: kein laufender Stack $NS (KD_NS=$NS dev/up.sh)" >&2; exit 2; }
[ "$(docker inspect -f '{{.State.Running}}' "knorke-dev-$NS-nc" 2>/dev/null)" = true ] || { echo "abnahme seed: Container knorke-dev-$NS-nc läuft nicht" >&2; exit 2; }
exec node "$ROOT/dev/abnahme/seed.mjs" "$NS"
