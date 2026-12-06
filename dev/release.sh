#!/usr/bin/env bash
# SPDX-FileCopyrightText: 2026 hotochan123
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Release directory (SPEC-M1 §10 P9, Revision 19 T4-08): what factory/deploy.sh
# deploys to try, and the source of the manual ways of docs/ENTWICKLUNG.md §10
# (P9, hotfix). Never for the App Store: store releases are made by the nc-factory
# (/factory release knorke, docs/ENTWICKLUNG.md §11; factory job 315).
#
#   dev/release.sh            → dev/release/out/knorke-<version>/
#                               dev/release/out/knorke-<version>.tar.gz (top folder knorke/)
#                               dev/release/out/knorke-<version>.tar.gz.sha256
#
# 1. node build/check-fresh.mjs must report "0 differing" (and exit 0): js/
#    and css/ are built from exactly the sources on disk (SPEC-M1 §6.13,
#    R18/R19); its indented CSS line "  css: <n> src/styles entries, 0 differing,
#    0 missing" must be there (T4-26). A stale bundle never becomes a release.
# 2. The version comes from appinfo/info.xml (<version>, x.y.z).
# 3. Copied: exactly the runtime folders RUNTIME_DIRS and the root files
#    RUNTIME_FILES – never dev/, tests/, node_modules/, src/, build/, docs/,
#    tools/, no companion file of the checks (EXCLUDE: js/knorke-style.fresh.json,
#    T4-26) and no code signature (EXCLUDE: appinfo/signature.json; with it
#    Nextcloud checks the app's integrity from then on). dev/selftest/release.test.mjs
#    pins both lists.
# 3b. Every file of the release directory (binaries and the root files too) is
#    searched for a PEM private key. A hit (named by its path below the release,
#    which is its path in the source tree; never its content) or a search that
#    fails (grep 2, e.g. an unreadable file) removes the release directory and
#    ends with exit 1: no archive. So factory/deploy.sh, P9 and the hotfix stop
#    before they touch any target. Only PEM text is found (no DER or PGP key,
#    no password or token).
# 3c. A file git does not track (untracked or ignored) in a versioned runtime
#    folder (VERSIONED_DIRS: all but the build output js/ and css/; EXCLUDE
#    aside) stops the release the same way, named by its path; so does a $ROOT
#    that is no git work tree.
# 4. The archive holds the folder knorke/ (the app id, as Nextcloud expects
#    it below custom_apps/), its entries sorted, owner 0, one fixed mtime, so
#    the same tree gives the same archive; the .sha256 file is in the format
#    of sha256sum (check with: cd dev/release/out && sha256sum -c knorke-<v>.tar.gz.sha256).
#
# Takes no arguments (any argument: usage, exit 2, nothing written). Nothing
# outside dev/release/out is written, nothing else below it either (left-overs
# of the store mode before factory job 315 stay as they are); an existing release
# directory of the same version is replaced. Needs node, tar, gzip, sha256sum.
# Exit: 0 written; 1 check-fresh not green, a private key in the release or a
# failed search for one, an untracked runtime file, a step failed; 2 usage.
set -euo pipefail

# release.sh works on no namespace: a KD_NS in the caller's environment must not
# pick one (nor trip the namespace guard of dev/lib.sh); like dev/build.sh.
unset KD_NS
# shellcheck source=dev/lib.sh
. "$(dirname "${BASH_SOURCE[0]}")/lib.sh"

OUT="$DEV/release/out"
APP_ID=knorke
RUNTIME_DIRS="appinfo lib templates img js css l10n"
# the runtime folders git tracks (js/ and css/ are build output): nothing untracked ships from them (3c)
VERSIONED_DIRS="appinfo lib templates img l10n"
RUNTIME_FILES="LICENSE README.md THIRD-PARTY.md CHANGELOG.md"
# companion files of the checks and the code signature inside the runtime folders: never shipped
EXCLUDE="js/knorke-style.fresh.json appinfo/signature.json"
# one mtime for every archive entry (reproducible archive)
MTIME="2026-01-01 00:00:00 UTC"

USAGE="usage: dev/release.sh"
[ $# -eq 0 ] || { printf '%s\n' "$USAGE" >&2; exit 2; }

for t in node tar gzip sha256sum; do
    command -v "$t" >/dev/null || die "$t fehlt"
done

# pack DIR: DIR/$NAME → DIR/$NAME.tar.gz (top folder knorke/, sorted, owner 0,
# one mtime) and DIR/$NAME.tar.gz.sha256 in the format of sha256sum
pack() {
    tar --sort=name --owner=0 --group=0 --numeric-owner --mtime="$MTIME" \
        --transform "s,^$NAME,$APP_ID," -C "$1" -cf - "$NAME" | gzip -n -9 >"$1/$NAME.tar.gz"
    (cd "$1" && sha256sum "$NAME.tar.gz" >"$NAME.tar.gz.sha256")
}

# no_private_key DIR SHOWN HINT: exit 1 if a file below DIR holds a PEM private key, named as
# SHOWN<path below DIR> and followed by HINT (never its content); also exit 1 if the search
# itself fails (grep 2, e.g. an unreadable file), so nothing goes unscanned
no_private_key() {
    local hits rc=0
    hits="$(grep -rlE -- '-----BEGIN ([A-Z0-9]+ )*PRIVATE KEY-----' "$1")" || rc=$?
    [ "$rc" -le 1 ] || die "die Suche nach privaten Schlüsseln in $1 ist gescheitert (grep endete mit $rc)"
    if [ -n "$hits" ]; then
        hits="${hits%%$'\n'*}"
        die "$2${hits#"$1"/} enthält einen privaten Schlüssel – $3"
    fi
}

# --- 1. the bundle is fresh ---------------------------------------------------
FRESH="$(cd "$ROOT" && node build/check-fresh.mjs 2>&1)" && rc=0 || rc=$?
printf '%s\n' "$FRESH" >&2
[ "$rc" -eq 0 ] || die "build/check-fresh.mjs endete mit $rc – erst dev/build.sh, dann erneut"
printf '%s\n' "$FRESH" | grep -Eq '(^|[^0-9])0 differing' || die "check-fresh meldet nicht „0 differing“"
if printf '%s\n' "$FRESH" | grep -Eq '[1-9][0-9]* differing'; then
    die "check-fresh meldet abweichende Quellen"
fi
# the CSS line of check-fresh (R19 T4-26, since build 3 of stage 4): present and green; a
# check-fresh without it does not cover a CSS-only change
printf '%s\n' "$FRESH" | grep -Eq '^  css: [0-9]+ src/styles entries, 0 differing, 0 missing$' \
    || die "check-fresh meldet keine grüne CSS-Zeile („  css: <n> src/styles entries, 0 differing, 0 missing“)"

# --- 2. version -----------------------------------------------------------------
VERSION="$(sed -n 's:^ *<version>\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)</version> *$:\1:p' "$ROOT/appinfo/info.xml" | head -n 1)"
[ -n "$VERSION" ] || die "appinfo/info.xml: <version> fehlt"
NAME="$APP_ID-$VERSION"
DEST="$OUT/$NAME"
TGZ="$OUT/$NAME.tar.gz"

# --- 3. copy --------------------------------------------------------------------
for d in $RUNTIME_DIRS; do
    [ -d "$ROOT/$d" ] && [ ! -L "$ROOT/$d" ] || die "Laufzeit-Verzeichnis $d fehlt"
done
for f in $RUNTIME_FILES; do
    [ -f "$ROOT/$f" ] && [ ! -L "$ROOT/$f" ] || die "Laufzeit-Datei $f fehlt"
done
mkdir -p "$OUT"
rm -rf -- "${DEST:?}" "${TGZ:?}" "${TGZ:?}.sha256"
mkdir -p "$DEST"
for d in $RUNTIME_DIRS; do
    cp -R -- "$ROOT/$d" "$DEST/$d"
done
for f in $RUNTIME_FILES; do
    cp -- "$ROOT/$f" "$DEST/$f"
done
for x in $EXCLUDE; do
    rm -f -- "${DEST:?}/$x"
done
# no symlinks, nothing executable that a web server could run
find "$DEST" -type l -exec rm -f -- {} +
find "$DEST" -type f -exec chmod 0644 {} +
find "$DEST" -type d -exec chmod 0755 {} +

# --- 3b. no private key in the release (every run) -------------------------------
# a second copy or hard link of the signing key, a stray test key: nothing of it ships, and no
# copy of it stays below dev/release/out to be copied by hand; the path below the release is
# the path in the source tree
if ! (no_private_key "$DEST" "" "aus dem Quellbaum entfernen, kein Release geschrieben. War er schon auf try oder Prod, gilt er als offengelegt (docs/ENTWICKLUNG.md §11)"); then
    rm -rf -- "${DEST:?}"
    exit 1
fi

# --- 3c. only what git tracks in the versioned runtime folders ---------------------
# js/ and css/ are build output (ignored by git, checked by check-fresh); in every other
# runtime folder a file git does not track (untracked or ignored: a local note, a dump, a
# test file) would ship unseen, so it stops the release (named, never its content). Also
# needs $ROOT to be a git work tree. Runs after 3b, so a private key keeps its own message.
EXCL=()
for x in $EXCLUDE; do EXCL+=(":(exclude)$x"); done
# shellcheck disable=SC2086
STRAY="$(git -C "$ROOT" ls-files --others -- $VERSIONED_DIRS "${EXCL[@]}" 2>/dev/null)" && rc=0 || rc=$?
if [ "$rc" -ne 0 ]; then
    rm -rf -- "${DEST:?}"
    die "$ROOT ist kein Git-Arbeitsbaum (git ls-files endete mit $rc), kein Release geschrieben"
fi
if [ -n "$STRAY" ]; then
    rm -rf -- "${DEST:?}"
    die "${STRAY%%$'\n'*} ist nicht in Git – committen oder entfernen, kein Release geschrieben"
fi

# --- 4. archive -----------------------------------------------------------------
pack "$OUT"
FILES="$(find "$DEST" -type f | wc -l)"
log "fertig: $DEST ($FILES Dateien), $TGZ, $(cut -d' ' -f1 "$TGZ.sha256")"
printf '%s\n' "$DEST"
