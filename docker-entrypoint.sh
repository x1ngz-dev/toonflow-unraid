#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" -eq 0 ]]; then
  mkdir -p /app/data /app/data/workspaces
  chown bun:bun /app/data /app/data/workspaces
  bun /app/scripts/unraid-compat.mjs
  gosu bun "$@" &
else
  bun /app/scripts/unraid-compat.mjs
  "$@" &
fi
app_pid=$!

shutdown() {
  kill -TERM "$app_pid" 2>/dev/null || true
  if [[ -n "${proxy_pid:-}" ]]; then kill -TERM "$proxy_pid" 2>/dev/null || true; fi
  wait "$app_pid" 2>/dev/null || true
  if [[ -n "${proxy_pid:-}" ]]; then wait "$proxy_pid" 2>/dev/null || true; fi
}
trap shutdown TERM INT

ready=0
for _ in $(seq 1 60); do
  if curl --silent --fail http://127.0.0.1:3001/ >/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$app_pid" 2>/dev/null; then
    wait "$app_pid"
    exit $?
  fi
  sleep 1
done
if [[ "$ready" -ne 1 ]]; then
  echo "Toonflow did not become ready on 127.0.0.1:3001 within 60 seconds." >&2
  exit 1
fi

nginx -g 'daemon off;' &
proxy_pid=$!

set +e
wait -n "$app_pid" "$proxy_pid"
status=$?
set -e
shutdown
exit "$status"
