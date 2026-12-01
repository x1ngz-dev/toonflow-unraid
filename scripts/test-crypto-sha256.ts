import { strict as assert } from "node:assert";
import { createHash, randomBytes } from "node:crypto";
import { sha256Hex, sha256HexFallback } from "../apps/web/src/lib/cryptoSha256";

const encoder = new TextEncoder();
const samples = [
  new Uint8Array(),
  encoder.encode("abc"),
  encoder.encode("The quick brown fox jumps over the lazy dog"),
  encoder.encode("繁體中文 / Toonflow / 🎬"),
  randomBytes(55),
  randomBytes(56),
  randomBytes(63),
  randomBytes(64),
  randomBytes(65),
  randomBytes(1024 * 3 + 17),
];

for (const sample of samples) {
  const expected = createHash("sha256").update(sample).digest("hex");
  assert.equal(sha256HexFallback(sample), expected, `fallback mismatch for ${sample.length} bytes`);
  assert.equal(await sha256Hex(sample), expected, `dispatcher mismatch for ${sample.length} bytes`);
}

console.log(`SHA-256 fallback passed ${samples.length} test vectors.`);
