# the four local apps can share a relay. it only polls on demand.
air_pid=""
start_air() {
  local status
  status="$(curl -s -o /dev/null -w '%{http_code}' --max-time 2 -X OPTIONS -H 'Origin: http://127.0.0.1:8785' http://127.0.0.1:8766/flights/beirut || true)"
  if [[ "$status" == 204 ]]; then return; fi
  if [[ "$status" != 000 ]]; then
    echo "The existing service on 8766 does not support regional air traffic. Simulated flights remain available." >&2
    return
  fi
  bun scene/air-feed.mjs &
  air_pid=$!
  trap 'stop_phone; kill "$air_pid" 2>/dev/null || true' EXIT
}
wait_for_services() {
  wait_for_phone
  if [[ -n "$air_pid" ]]; then
    echo "Keep this terminal open for live air traffic."
    wait "$air_pid"
  fi
}
