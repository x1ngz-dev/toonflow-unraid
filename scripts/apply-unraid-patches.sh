#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="${1:?Usage: apply-unraid-patches.sh <upstream-source-dir>}"
CUSTOM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MAIN_FILE="$SOURCE_DIR/apps/web/src/main.ts"
POLYFILL_SOURCE="$CUSTOM_DIR/apps/web/src/lib/cryptoRandomUUIDPolyfill.ts"
POLYFILL_TARGET="$SOURCE_DIR/apps/web/src/lib/cryptoRandomUUIDPolyfill.ts"
IMPORT_LINE='import "@/lib/cryptoRandomUUIDPolyfill";'

test -f "$MAIN_FILE"
test -f "$POLYFILL_SOURCE"
mkdir -p "$(dirname "$POLYFILL_TARGET")"

if [[ -e "$POLYFILL_TARGET" ]]; then
  if ! cmp -s "$POLYFILL_SOURCE" "$POLYFILL_TARGET"; then
    echo "::error::Upstream already contains a different cryptoRandomUUIDPolyfill.ts; refusing to overwrite it."
    exit 1
  fi
else
  cp "$POLYFILL_SOURCE" "$POLYFILL_TARGET"
fi

if ! grep -Fq "$IMPORT_LINE" "$MAIN_FILE"; then
  tmp_file="$(mktemp)"
  printf '%s\n' "$IMPORT_LINE" > "$tmp_file"
  cat "$MAIN_FILE" >> "$tmp_file"
  cat "$tmp_file" > "$MAIN_FILE"
  rm -f "$tmp_file"
fi

grep -Fq "$IMPORT_LINE" "$MAIN_FILE"
grep -Fq 'globalThis.crypto.getRandomValues(bytes)' "$POLYFILL_TARGET"
grep -Fq 'RFC 4122 version 4 UUID' "$POLYFILL_TARGET"

echo "Unraid LAN HTTP crypto.randomUUID compatibility patch applied and verified."
