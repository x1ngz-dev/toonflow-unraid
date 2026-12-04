#!/usr/bin/env bash
set -Eeuo pipefail

APP_PORT="${TOONFLOW_SERVER_PORT:-3001}"
CERT_DIR="${TOONFLOW_TLS_DIR:-/etc/nginx/certs}"
TLS_CERT="${TOONFLOW_TLS_CERT:-$CERT_DIR/tls.crt}"
TLS_KEY="${TOONFLOW_TLS_KEY:-$CERT_DIR/tls.key}"

# A user-provided certificate/key pair takes precedence. If none is mounted,
# create a persistent self-signed certificate in the mapped cert directory.
if [[ -s "$TLS_CERT" && -s "$TLS_KEY" ]]; then
  echo "Using mounted TLS certificate: $TLS_CERT"
elif [[ ! -e "$TLS_CERT" && ! -e "$TLS_KEY" ]]; then
  mkdir -p "$CERT_DIR"
  SAN="${TOONFLOW_TLS_SAN:-DNS:localhost,IP:127.0.0.1}"
  echo "No TLS certificate found; generating a self-signed certificate."
  openssl req -x509 -nodes -newkey rsa:2048 -days "${TOONFLOW_TLS_DAYS:-825}" \
    -keyout "$TLS_KEY" -out "$TLS_CERT" \
    -subj "/CN=${TOONFLOW_TLS_CN:-localhost}" \
    -addext "subjectAltName=$SAN"
  chmod 0644 "$TLS_CERT"
  chmod 0600 "$TLS_KEY"
else
  echo "TLS certificate and key must both exist and be non-empty." >&2
  exit 1
fi

nginx -t

if [[ "$(id -u)" -eq 0 ]]; then
  mkdir -p /app/data /app/data/workspaces
  # Only adjust mount-point ownership. Never recursively chown user files.
  chown bun:bun /app/data /app/data/workspaces
  gosu bun "$@" &
else
  "$@" &
fi
app_pid=$!

shutdown() {
  kill -TERM "$app_pid" 2>/dev/null || true
  if [[ -n "${proxy_pid:-}" ]]; then
    kill -TERM "$proxy_pid" 2>/dev/null || true
  fi
  wait "$app_pid" 2>/dev/null || true
  if [[ -n "${proxy_pid:-}" ]]; then
    wait "$proxy_pid" 2>/dev/null || true
  fi
}
trap shutdown TERM INT

ready=0
for _ in $(seq 1 60); do
  if curl --silent --fail "http://127.0.0.1:$APP_PORT/" >/dev/null; then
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
  echo "Toonflow did not become ready on 127.0.0.1:$APP_PORT within 60 seconds." >&2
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
