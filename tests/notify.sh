#!/usr/bin/env bash
# Exercise the actual job bodies with local stand-ins. No credentials or dispatch.
set -euo pipefail
workflow=.github/workflows/publish.yml
temp=$(mktemp -d)
trap 'rm -f "$temp"/{log,out,step1,step2,step3}; rmdir "$temp"' EXIT
awk -v dir="$temp" '/^        run: \|$/ {n++; active=1; next}
  /^        [^ ]|^      -/ {active=0}
  /^          / && active { print substr($0,11) > (dir "/step" n) }' "$workflow"
export REVISION=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa GITHUB_RUN_ID=1
export GITHUB_OUTPUT=$temp/out
git() { echo "${HEAD_SHA:-$REVISION}"; }
python3() { cat >/dev/null; [[ "${LIVE:-old}" = "$REVISION" ]]; }
gh() {
  [[ "$*" == 'workflow run head-spinner.yml --repo chameleonjp-lab/chameleonjp-home-pages --ref main' ]] || exit 2
  echo dispatch >> "$temp/log"
  return "${denied:-0}"
}
sleep() { SECONDS=900; }
step() (source "$temp/step$1")
reject() { if step "$1"; then echo "Expected failure: $1"; exit 1; fi; }
: >"$GITHUB_OUTPUT"
HEAD_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb step 1
test ! -s "$GITHUB_OUTPUT"
step 1
grep -Fx current=true "$GITHUB_OUTPUT"
# Lack of credentials can never prove the release. Keep the final check mandatory.
grep -A1 'name: Confirm publication on chameleonjp.com' "$workflow" | grep -Fq "if: steps.revision.outputs.current == 'true'"
GH_TOKEN='' step 2 | grep -Fq 'No direct dispatch'
test ! -e "$temp/log"
reject 3
LIVE=$REVISION step 3
GH_TOKEN=fixture HEAD_SHA=other step 2
test ! -e "$temp/log"
GH_TOKEN=fixture denied=1 step 2 | grep -Fq 'failed three times'
reject 3
LIVE=$REVISION step 3
test "$(wc -l <"$temp/log")" = 3
GH_TOKEN=fixture step 2
test "$(wc -l <"$temp/log")" = 4
reject 3
HEAD_SHA=other step 3
LIVE=$REVISION step 3
command python3 tests/notify-files.py
echo 'Notification simulation passed'
