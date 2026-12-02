import assert from "node:assert/strict";
import { mkdtemp, mkdir, readFile, rm, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, webcrypto } from "node:crypto";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const patcher = resolve(here, "unraid-compat.mjs");
const bridge = resolve(here, "unraid-compat-browser.js");
const temp = await mkdtemp(join(tmpdir(), "toonflow-unraid-test-"));
const web = join(temp, "web");
const scripts = join(temp, "scripts");
await mkdir(join(web, "assets"), { recursive: true });
await mkdir(scripts);
await copyFile(bridge, join(scripts, "unraid-compat-browser.js"));
const html = join(web, "index.html");
const bundle = join(web, "assets", "index-abc.js");
await writeFile(html, '<!doctype html><html><head></head><body><script type="module" src="/assets/index-abc.js"></script></body></html>');
await writeFile(bundle, 'crypto.subtle.digest("SHA-256", data); crypto.randomUUID();');

function runPatcher() {
  return spawnSync(process.execPath, [patcher], {
    encoding: "utf8",
    env: { ...process.env, TOONFLOW_WEB_ROOT: web, TOONFLOW_COMPAT_DIR: scripts },
  });
}
try {
  const first = runPatcher();
  assert.equal(first.status, 0, first.stderr || first.stdout);
  const patched = await readFile(bundle, "utf8");
  assert.match(patched, /__TOONFLOW_UNRAID_COMPAT__\.digest/);
  assert.match(patched, /__TOONFLOW_UNRAID_COMPAT__\.randomUUID/);
  assert.match(patched, /__TOONFLOW_UNRAID_PATCHED__/);
  assert.match(await readFile(html, "utf8"), /unraid-compat-browser\.js/);

  const second = runPatcher();
  assert.equal(second.status, 0, second.stderr || second.stdout);
  assert.equal((await readFile(bundle, "utf8")), patched, "second run must not modify patched bundles");

  const sandbox = {
    crypto: { subtle: undefined, getRandomValues: bytes => webcrypto.getRandomValues(bytes) },
    isSecureContext: false,
    Promise, ArrayBuffer, Uint8Array, DataView, BigInt, DOMException, Object, Array, TypeError, Error, console,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(await readFile(bridge, "utf8"), sandbox);
  const encoder = new TextEncoder();
  for (const value of ["", "abc", "繁體中文 / Toonflow / 🎬"]) {
    const input = encoder.encode(value);
    const actual = Buffer.from(await sandbox.__TOONFLOW_UNRAID_COMPAT__.digest("SHA-256", input)).toString("hex");
    const expected = createHash("sha256").update(input).digest("hex");
    assert.equal(actual, expected, "runtime SHA-256 must match native SHA-256");
  }
  assert.match(sandbox.__TOONFLOW_UNRAID_COMPAT__.randomUUID(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(sandbox.crypto.subtle, undefined, "bridge must not overwrite crypto.subtle");

  const badWeb = join(temp, "bad-web");
  await mkdir(join(badWeb, "assets"), { recursive: true });
  await writeFile(join(badWeb, "index.html"), "<html><head></head></html>");
  await writeFile(join(badWeb, "assets", "main.js"), "console.log('no known crypto calls');");
  const bad = spawnSync(process.execPath, [patcher], {
    encoding: "utf8",
    env: { ...process.env, TOONFLOW_WEB_ROOT: badWeb, TOONFLOW_COMPAT_DIR: scripts },
  });
  assert.notEqual(bad.status, 0, "unknown upstream bundle layout must fail closed");

  console.log("Runtime patch tests passed: bundle rewrite, injection, idempotency, SHA-256 vectors, UUID, no crypto mutation, unknown-layout refusal.");
} finally {
  await rm(temp, { recursive: true, force: true });
}
