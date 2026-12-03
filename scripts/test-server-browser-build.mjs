import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const temp = await mkdtemp(join(tmpdir(), "toonflow-server-browser-test-"));
const sourcePath = join(temp, "platform.ts");
const source = 'export const value = { browserSupported: desktop || development, };';
try {
  await writeFile(sourcePath, source);
  const run = spawnSync(process.execPath, [join(root, "scripts/enable-server-browser-build.mjs")], {
    encoding: "utf8",
    env: { ...process.env, TOONFLOW_PLATFORM_SOURCE: sourcePath },
  });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  const patched = await readFile(sourcePath, "utf8");
  assert.match(patched, /browserSupported: desktop \|\| development \|\| process\.env\.TOONFLOW_ENABLE_SERVER_BROWSER === "1"/);

  const badPath = join(temp, "bad-platform.ts");
  await writeFile(badPath, "export const value = { browserSupported: desktop || development || native, };");
  const bad = spawnSync(process.execPath, [join(root, "scripts/enable-server-browser-build.mjs")], {
    encoding: "utf8",
    env: { ...process.env, TOONFLOW_PLATFORM_SOURCE: badPath },
  });
  assert.notEqual(bad.status, 0, "unknown upstream platform code must fail closed");
  console.log("Server browser build patch tests passed.");
} finally {
  await rm(temp, { recursive: true, force: true });
}
