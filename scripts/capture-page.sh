#!/usr/bin/env bash
set -euo pipefail

URL="${1:?Usage: scripts/capture-page.sh <url> [output-dir]}"
OUT="${2:-artifacts/visual}"
mkdir -p "$OUT"

if ! command -v npx >/dev/null 2>&1; then
  echo "npx is required (Node.js)." >&2
  exit 1
fi

# Playwright CLI is invoked through npx so this helper does not force a runtime
# dependency into the production application bundle.
capture() {
  local name="$1"
  local viewport="$2"
  npx --yes playwright screenshot \
    --browser chromium \
    --viewport-size="$viewport" \
    --full-page \
    "$URL" "$OUT/$name.png"
}

capture desktop "1440,1000"
capture tablet "834,1112"
capture mobile "390,844"

echo "Screenshots saved in: $OUT"
echo "Also inspect at 320x720 and capture light/dark + locale variants when relevant."
