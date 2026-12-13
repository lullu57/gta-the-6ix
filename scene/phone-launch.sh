# sourced by each local game launcher while in the project root
phone_root=$PWD
phone_pid=""

phone_ready() {
  [[ "$(curl -fsS --max-time 2 http://127.0.0.1:8768/health 2>/dev/null)" == toronto-drive-phone ]]
}

phone_build_current() {
  # gamepad labels can vary between cities without changing phone compatibility.
  [[ -f "$1/deck/controller-panel.js" ]] &&
    grep -Fq './phone-origins.js' "$1/deck/controller-panel.js" &&
    cmp -s "$phone_root/deck/phone-origins.js" "$1/deck/phone-origins.js"
}

start_phone() {
  if phone_ready; then return; fi
  if [[ ! -d "$phone_root/scene/node_modules/qrcode" ]]; then
    if ! (cd "$phone_root/scene" && bun install --frozen-lockfile); then
      echo "Phone pairing needs the scene dependencies." >&2
      return
    fi
  fi
  bun "$phone_root/scene/phone-relay.mjs" &
  phone_pid=$!
  trap stop_phone EXIT
}

stop_phone() {
  if [[ -n "$phone_pid" ]]; then kill "$phone_pid" 2>/dev/null || true; fi
}

wait_for_phone() {
  if [[ -n "$phone_pid" ]]; then
    echo "Keep this terminal open for phone control."
    wait "$phone_pid"
  fi
}
