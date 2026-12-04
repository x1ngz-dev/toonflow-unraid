#!/usr/bin/env bash
set -euo pipefail

DATA_DIR="${TOONFLOW_DATA_DIR:-/app/data}"
CERT_DIR="${TOONFLOW_CERT_DIR:-/etc/nginx/certs}"
TLS_CERT="${CERT_DIR}/tls.crt"
TLS_KEY="${CERT_DIR}/tls.key"
TLS_SAN="${TOONFLOW_TLS_SAN:-DNS:localhost,IP:127.0.0.1}"

mkdir -p "$DATA_DIR/workspaces" "$CERT_DIR" /run/nginx

if [[ ! -s "$TLS_CERT" && ! -s "$TLS_KEY" ]]; then
  openssl req -x509 -nodes -newkey rsa:2048 -sha256 -days 825 \
    -keyout "$TLS_KEY" \
    -out "$TLS_CERT" \
    -subj "/CN=Toonflow" \
    -addext "subjectAltName=$TLS_SAN"
elif [[ ! -s "$TLS_CERT" || ! -s "$TLS_KEY" ]]; then
  echo "TLS certificate and key must both exist: $TLS_CERT and $TLS_KEY" >&2
  exit 1
fi

chmod 0644 "$TLS_CERT"
chmod 0600 "$TLS_KEY"

if [[ "$(id -u)" -eq 0 ]]; then
  chown bun:bun "$DATA_DIR" "$DATA_DIR/workspaces"
  gosu bun "$@" &
  app_pid=$!
else
  "$@" &
  app_pid=$!
fi

shutdown() {
  kill -TERM "$app_pid" 2>/dev/null || true
  wait "$app_pid" 2>/dev/null || true
}

trap shutdown TERM INT

nginx -t
nginx -g 'daemon off;' &
nginx_pid=$!

set +e
wait -n "$app_pid" "$nginx_pid"
status=$?
set -e

kill -TERM "$app_pid" "$nginx_pid" 2>/dev/null || true
wait "$app_pid" 2>/dev/null || true
wait "$nginx_pid" 2>/dev/null || true
exit "$status"
