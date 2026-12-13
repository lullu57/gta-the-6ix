#!/bin/bash
set -eu
cd -P "$(dirname "$0")/.."
source /Volumes/Exact/env.sh

home="http://127.0.0.1:${LAUNCH_PORT:-8790}/"
ready(){
  curl -fsS --max-time 2 "${home}wordmark.svg" 2>/dev/null | cmp -s - launch/public/wordmark.svg
}
site_pid=""
if ! ready; then
  bun launch/serve.mjs &
  site_pid=$!
  trap 'kill "$site_pid" 2>/dev/null || true' EXIT
  for attempt in {1..50}; do
    if ready; then break; fi
    sleep .1
  done
  ready || { echo "Unable to open $home"; exit 1; }
fi

echo "Keep this window open while playing."
open "$home"
if [[ -z "${GAME_URL:-}" ]] && ! curl -fsS --max-time 2 http://127.0.0.1:8765/app.plan >/dev/null 2>&1; then
  ./play --no-open
fi
if [[ -n "$site_pid" ]]; then wait "$site_pid"; fi
