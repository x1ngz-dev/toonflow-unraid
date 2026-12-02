#!/usr/bin/env bash
set -euo pipefail

# Bind-mounted Unraid directories replace image build-time ownership.
# Only fix the mount points; never recursively chown user workspace contents.
if [[ "$(id -u)" -eq 0 ]]; then
  mkdir -p /app/data /app/data/workspaces
  chown bun:bun /app/data /app/data/workspaces

  # Patch compiled frontend assets at container startup. Upstream TypeScript
  # source is built unchanged; patch failures stop startup rather than serving
  # a partially patched UI.
  bun /app/scripts/unraid-compat.mjs
  exec gosu bun "$@"
fi

# Non-root deployments must provide writable build assets for the runtime patch.
bun /app/scripts/unraid-compat.mjs
exec "$@"
