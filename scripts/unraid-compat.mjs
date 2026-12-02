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

const bundles = await Promise.all(jsFiles.map(async path => ({ path, original: await readFile(path, "utf8") })));
const digestPattern = /\bcrypto\.subtle\.digest\s*\(/g;
const uuidPattern = /\bcrypto\.randomUUID\s*\(\s*\)/g;
let digestCount = 0;
let uuidCount = 0;
let patchedDigestCount = 0;
let patchedUuidCount = 0;

for (const bundle of bundles) {
  digestCount += [...bundle.original.matchAll(digestPattern)].length;
  uuidCount += [...bundle.original.matchAll(uuidPattern)].length;
  patchedDigestCount += (bundle.original.match(/__TOONFLOW_UNRAID_COMPAT__\.digest\s*\(/g) || []).length;
  patchedUuidCount += (bundle.original.match(/__TOONFLOW_UNRAID_COMPAT__\.randomUUID\s*\(/g) || []).length;
}

const alreadyPatched = digestCount === 0 && uuidCount === 0 &&
  patchedDigestCount > 0 && patchedUuidCount > 0 &&
  bundles.some(bundle => bundle.original.includes("__TOONFLOW_UNRAID_PATCHED__"));
if (!alreadyPatched && (digestCount === 0 || uuidCount === 0)) {
  throw new Error("Expected both native SHA-256 and UUID call sites; upstream bundle changed. Refusing to patch.");
}

let changedBundles = 0;
if (!alreadyPatched) {
  for (const bundle of bundles) {
    let patched = bundle.original.replace(digestPattern, () => "globalThis.__TOONFLOW_UNRAID_COMPAT__.digest(");
    patched = patched.replace(uuidPattern, () => "globalThis.__TOONFLOW_UNRAID_COMPAT__.randomUUID()");
    if (patched !== bundle.original) {
      bundle.patched = patched + "\n/*__TOONFLOW_UNRAID_PATCHED__*/\n";
      changedBundles++;
    }
  }
}

const bridgeSource = resolve(process.env.TOONFLOW_COMPAT_DIR || "/app/scripts", bridgeName);
const bridgeContent = await readFile(bridgeSource, "utf8");
const htmlUpdates = [];
for (const path of htmlFiles) {
  let html = await readFile(path, "utf8");
  if (!html.includes(bridgeName)) {
    const tag = '<script src="/unraid-compat-browser.js"></script>';
    if (!/<head(?:\s[^>]*)?>/i.test(html)) throw new Error("No HTML head element found in " + path + "; refusing unsafe injection.");
    html = html.replace(/<head(?:\s[^>]*)?>/i, match => match + "\n" + tag + "\n");
    htmlUpdates.push({ path, content: html });
  }
}

// Validate all target transformations before changing any served file.
for (const bundle of bundles) if (bundle.patched !== undefined) await writeFile(bundle.path, bundle.patched);
await writeFile(join(webRoot, bridgeName), bridgeContent);
for (const update of htmlUpdates) await writeFile(update.path, update.content);

console.log(JSON.stringify({
  webRoot,
  htmlEntrypoints: htmlFiles.length,
  jsBundles: jsFiles.length,
  changedBundles,
  digestCallSites: alreadyPatched ? patchedDigestCount : digestCount,
  uuidCallSites: alreadyPatched ? patchedUuidCount : uuidCount,
  mode: "runtime-only",
  alreadyPatched
}));
