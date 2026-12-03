import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const sourcePath = resolve(process.env.TOONFLOW_PLATFORM_SOURCE || "apps/server/src/lib/platform.ts");
const original = "browserSupported: desktop || development,";
const replacement = 'browserSupported: desktop || development || process.env.TOONFLOW_ENABLE_SERVER_BROWSER === "1",';
const source = await readFile(sourcePath, "utf8");

if (source.includes(replacement)) {
  console.log("Server browser build flag is already enabled.");
} else {
  const matches = source.split(original).length - 1;
  if (matches !== 1) {
    throw new Error(`Expected exactly one browserSupported platform expression in ${sourcePath}; found ${matches}. Refusing to patch changed upstream source.`);
  }
  await writeFile(sourcePath, source.replace(original, replacement));
  console.log("Enabled opt-in server browser support in the build input.");
}
