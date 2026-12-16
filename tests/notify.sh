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
curl() { echo "{\"commit\":\"${LIVE:-old}\",\"files\":{\"index.html\":1,\"src/app.js\":1}}"; }
gh() {
  [[ "$*" == 'workflow run head-spinner.yml --repo chameleonjp-lab/chameleonjp-home-pages --ref main' ]] || exit 2
  echo dispatch >> "$temp/log"
  return "${denied:-0}"
}
sleep() { SECONDS=900; }
step() (source "$temp/step$1")
reject() { if step "$1"; then echo "Expected failure: $1"; exit 1; fi; }
: >"$GITHUB_OUTPUT"
LIVE=$REVISION step 1
HEAD_SHA=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb step 1
test ! -s "$GITHUB_OUTPUT"
step 1
grep -Fx current=true "$GITHUB_OUTPUT"
GH_TOKEN='' reject 2
GH_TOKEN=fixture HEAD_SHA=other step 2
test ! -e "$temp/log"
GH_TOKEN=fixture denied=1 reject 2
test "$(wc -l <"$temp/log")" = 3
GH_TOKEN=fixture step 2
test "$(wc -l <"$temp/log")" = 4
reject 3
HEAD_SHA=other step 3
LIVE=$REVISION step 3
echo 'Notification simulation passed'
