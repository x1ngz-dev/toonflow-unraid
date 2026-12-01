#!/usr/bin/env bash
set -euo pipefail

# Bind-mounted Unraid directories replace the image's build-time ownership.
# Repair only the two mount-point directories; never recursively chown user data.
if [[ "$(id -u)" -eq 0 ]]; then
  mkdir -p /app/data /app/data/workspaces
  chown bun:bun /app/data /app/data/workspaces
  exec gosu bun "$@"
fi

exec "$@"
