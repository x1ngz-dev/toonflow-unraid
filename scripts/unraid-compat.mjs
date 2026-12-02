import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

const webRoot = resolve(process.env.TOONFLOW_WEB_ROOT || "/app/build/web");
const bridgeName = "unraid-compat-browser.js";

async function walk(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

const allFiles = await walk(webRoot);
const htmlFiles = allFiles.filter(path => path.endsWith(".html"));
const jsFiles = allFiles.filter(path => /\.m?js$/.test(path) && !path.endsWith(bridgeName));
if (!htmlFiles.length || !jsFiles.length) throw new Error("Unexpected Toonflow web build layout; refusing runtime patch.");

let digestCount = 0;
let uuidCount = 0;
let changedBundles = 0;
for (const path of jsFiles) {
  const original = await readFile(path, "utf8");
  let patched = original;
  patched = patched.replace(/\bcrypto\.subtle\.digest\s*\(/g, () => {
    digestCount++;
    return "globalThis.__TOONFLOW_UNRAID_COMPAT__.digest(";
  });
  patched = patched.replace(/\bcrypto\.randomUUID\s*\(\s*\)/g, () => {
    uuidCount++;
    return "globalThis.__TOONFLOW_UNRAID_COMPAT__.randomUUID()";
  });
  if (patched !== original) {
    patched += "\n/*__TOONFLOW_UNRAID_PATCHED__*/\n";
    await writeFile(path, patched);
    changedBundles++;
  }
}
if (digestCount === 0 || uuidCount === 0) {
  const contents = await Promise.all(jsFiles.map(path => readFile(path, "utf8")));
  if (!contents.some(source => source.includes("__TOONFLOW_UNRAID_PATCHED__"))) {
    throw new Error("Expected both SHA-256 and UUID call sites; upstream bundle changed. Refusing to patch.");
  }
}

const bridgeSource = resolve(process.env.TOONFLOW_COMPAT_DIR || "/app/scripts", bridgeName);
const bridgeTarget = join(webRoot, bridgeName);
await writeFile(bridgeTarget, await readFile(bridgeSource, "utf8"));

for (const path of htmlFiles) {
  let html = await readFile(path, "utf8");
  if (!html.includes(bridgeName)) {
    const tag = '<script src="/unraid-compat-browser.js"></script>';
    if (/<head(?:\s[^>]*)?>/i.test(html)) {
      html = html.replace(/<head(?:\s[^>]*)?>/i, match => match + "\n" + tag + "\n");
    } else {
      throw new Error("No HTML head element found in " + path + "; refusing unsafe injection.");
    }
    await writeFile(path, html);
  }
}
console.log(JSON.stringify({ webRoot, htmlEntrypoints: htmlFiles.length, jsBundles: jsFiles.length, changedBundles, digestCallSites: digestCount, uuidCallSites: uuidCount, mode: "runtime-only" }));
