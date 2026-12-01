#!/usr/bin/env bash
set -euo pipefail

SOURCE_DIR="${1:?Usage: apply-unraid-patches.sh <upstream-source-dir>}"
CUSTOM_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MAIN_FILE="$SOURCE_DIR/apps/web/src/main.ts"
UUID_SOURCE="$CUSTOM_DIR/apps/web/src/lib/cryptoRandomUUIDPolyfill.ts"
UUID_TARGET="$SOURCE_DIR/apps/web/src/lib/cryptoRandomUUIDPolyfill.ts"
SHA_SOURCE="$CUSTOM_DIR/apps/web/src/lib/cryptoSha256.ts"
SHA_TARGET="$SOURCE_DIR/apps/web/src/lib/cryptoSha256.ts"
CANVAS_FILE="$SOURCE_DIR/apps/web/src/pages/workspace/panels/canvas/canvasQueries.ts"
UUID_IMPORT='import "@/lib/cryptoRandomUUIDPolyfill";'
SHA_IMPORT='import { sha256Hex } from "@/lib/cryptoSha256";'

test -f "$MAIN_FILE"
test -f "$UUID_SOURCE"
test -f "$SHA_SOURCE"
test -f "$CANVAS_FILE"
mkdir -p "$SOURCE_DIR/apps/web/src/lib"

for pair in "$UUID_SOURCE:$UUID_TARGET" "$SHA_SOURCE:$SHA_TARGET"; do
  source_file="${pair%%:*}"
  target_file="${pair#*:}"
  if [[ -e "$target_file" ]]; then
    if ! cmp -s "$source_file" "$target_file"; then
      echo "::error::Upstream already contains a different $(basename "$target_file"); refusing to overwrite it."
      exit 1
    fi
  else
    cp "$source_file" "$target_file"
  fi
done

if ! grep -Fq "$UUID_IMPORT" "$MAIN_FILE"; then
  tmp_file="$(mktemp)"
  printf '%s\n' "$UUID_IMPORT" > "$tmp_file"
  cat "$MAIN_FILE" >> "$tmp_file"
  cat "$tmp_file" > "$MAIN_FILE"
  rm -f "$tmp_file"
fi

python3 - "$CANVAS_FILE" "$SHA_IMPORT" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
sha_import = sys.argv[2]
source = path.read_text()
old = '''    const digest = await crypto.subtle.digest("SHA-256", encoder.encode(JSON.stringify([name, filters, metadata, permissions])));
    signal.throwIfAborted();
    const key = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");'''
new = '''    const key = await sha256Hex(encoder.encode(JSON.stringify([name, filters, metadata, permissions])));
    signal.throwIfAborted();'''

if sha_import not in source:
    source = sha_import + "\\n" + source
if old in source:
    source = source.replace(old, new, 1)
elif 'await sha256Hex(encoder.encode(JSON.stringify([name, filters, metadata, permissions])))' not in source:
    raise SystemExit("Expected Canvas SHA-256 call was not found exactly once; refusing to patch.")
path.write_text(source)
PY

grep -Fq "$UUID_IMPORT" "$MAIN_FILE"
grep -Fq 'globalThis.crypto.getRandomValues(bytes)' "$UUID_TARGET"
grep -Fq "$SHA_IMPORT" "$CANVAS_FILE"
grep -Fq 'await sha256Hex(encoder.encode(JSON.stringify([name, filters, metadata, permissions])))' "$CANVAS_FILE"
if grep -Fq 'crypto.subtle.digest' "$CANVAS_FILE"; then
  echo "::error::Unpatched crypto.subtle.digest call remains in Canvas queries."
  exit 1
fi

WORKSPACE_FILE="$SOURCE_DIR/apps/server/src/utils/workspace/index.ts"
test -f "$WORKSPACE_FILE"

python3 - "$WORKSPACE_FILE" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
source = path.read_text()
anchor = 'export function isLocalWorkspaceRequest(req: Request) {'
old = 'return isLocalHostRequest(req) && sameOrigin && req.get("x-toonflow-workspace") === "1";'
new = 'return (isLocalHostRequest(req) || isTrustedNetworkRequest(req)) && sameOrigin && req.get("x-toonflow-workspace") === "1";'

helper = r"""function parseIpAddress(input: string): { version: 4 | 6; value: bigint; bits: 32 | 128 } | null {
  let address = input.trim().toLowerCase();
  if (!address) return null;
  if (address.startsWith("::ffff:")) address = address.slice(7);

  const ipv4Parts = address.split(".");
  if (ipv4Parts.length === 4 && ipv4Parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)) {
    const value = ipv4Parts.reduce((result, part) => (result << 8n) | BigInt(Number(part)), 0n);
    return { version: 4, value, bits: 32 };
  }

  if (!address.includes(":")) return null;
  const halves = address.split("::");
  if (halves.length > 2) return null;
  const parseGroups = (part: string) => part ? part.split(":").flatMap(group => {
    if (group.includes(".")) {
      const parsed = parseIpAddress(group);
      if (!parsed || parsed.version !== 4) return [];
      return [Number((parsed.value >> 16n) & 0xffffn).toString(16), Number(parsed.value & 0xffffn).toString(16)];
    }
    return /^[0-9a-f]{1,4}$/.test(group) ? [group] : [];
  }) : [];
  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - left.length - right.length;
  if (halves.length === 2 && missing < 1) return null;
  const groups = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right];
  if (groups.length !== 8) return null;
  const value = groups.reduce((result, group) => (result << 16n) | BigInt(parseInt(group, 16)), 0n);
  return { version: 6, value, bits: 128 };
}

function isIpInCidr(address: string, cidr: string): boolean {
  const [networkAddress, prefixText, ...extra] = cidr.trim().split("/");
  if (!networkAddress || extra.length) return false;
  const addressIp = parseIpAddress(address);
  const networkIp = parseIpAddress(networkAddress);
  if (!addressIp || !networkIp || addressIp.version !== networkIp.version) return false;
  const prefix = prefixText === undefined ? networkIp.bits : Number(prefixText);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > networkIp.bits) return false;
  const shift = BigInt(networkIp.bits - prefix);
  return (addressIp.value >> shift) === (networkIp.value >> shift);
}

function isTrustedNetworkRequest(req: Request): boolean {
  if (isMobileLinkRequest(req) || req.res?.locals.multiTenantWeb || req.res?.locals.multiTenantUser?.role === "user") return false;
  if (conf.get("settings", {}).multiTenantEnabled === true && req.res?.locals.multiTenantUser?.role !== "admin") return false;
  const trustedNetworks = process.env.TOONFLOW_TRUSTED_NETWORKS
    ?.split(",")
    .map(network => network.trim())
    .filter(Boolean) ?? [];
  const remoteAddress = req.socket.remoteAddress ?? "";
  return trustedNetworks.some(network => isIpInCidr(remoteAddress, network));
}

"""

if "function isTrustedNetworkRequest(req: Request)" not in source:
    if source.count(anchor) != 1 or source.count(old) != 1:
        raise SystemExit("Expected upstream workspace permission code was not found exactly once; refusing to patch.")
    source = source.replace(anchor, helper + anchor, 1)
    source = source.replace(old, new, 1)
elif new not in source:
    raise SystemExit("Trusted-network helper exists but permission expression differs; refusing to patch.")

path.write_text(source)
PY

grep -Fq 'function isTrustedNetworkRequest(req: Request)' "$WORKSPACE_FILE"
grep -Fq 'process.env.TOONFLOW_TRUSTED_NETWORKS' "$WORKSPACE_FILE"
grep -Fq 'isLocalHostRequest(req) || isTrustedNetworkRequest(req)' "$WORKSPACE_FILE"

echo "Unraid HTTP crypto, Canvas digest, and trusted-network patches applied and verified."
