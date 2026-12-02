import { readFile, writeFile } from "node:fs/promises";

const serverPath = new URL("../apps/server/src/utils/mobileLink/index.ts", import.meta.url);
const webPath = new URL("../apps/web/src/components/settings/panels/deviceLink/index.vue", import.meta.url);
let server = await readFile(serverPath, "utf8");
let web = await readFile(webPath, "utf8");

const serverOriginal = server;
const webOriginal = web;

const imports = 'import { hostname, networkInterfaces } from "node:os";';
if (!server.includes(imports)) throw new Error("Unexpected upstream mobileLink imports; refusing patch.");
server = server.replace(imports, imports + '\nimport { isIP } from "node:net";');

const configAnchor = 'const pairingKey = Symbol("mobileLinkPairing");';
if (!server.includes(configAnchor)) throw new Error("Missing mobileLink runtime anchor.");
server = server.replace(configAnchor, configAnchor + `

const MOBILE_LINK_INTERNAL_PORT = 43124;
const mobileLinkPublicPort = (() => {
  const raw = process.env.TOONFLOW_MOBILE_LINK_PORT || "43123";
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("TOONFLOW_MOBILE_LINK_PORT must be an integer from 1 to 65535.");
  }
  return port;
})();
const mobileLinkPublicHost = (process.env.TOONFLOW_MOBILE_LINK_HOST || "").trim();
if (mobileLinkPublicHost && isIP(mobileLinkPublicHost) === 0) {
  throw new Error("TOONFLOW_MOBILE_LINK_HOST must be a literal IPv4 or IPv6 address.");
}
function mobileLinkPublicAddress() {
  if (!mobileLinkPublicHost) return undefined;
  const host = mobileLinkPublicHost.includes(":") ? \\`[\\${mobileLinkPublicHost}]\\` : mobileLinkPublicHost;
  return \`http://\${host}:\${mobileLinkPublicPort}\`;
}`);

const defaultConfig = 'return conf.get("mobileLink", { enabled: false, port: 43123, publicUrl: "", directories: [], devices: [] });';
if (!server.includes(defaultConfig)) throw new Error("Unexpected mobileLink default config; refusing patch.");
server = server.replace(defaultConfig, 'return conf.get("mobileLink", { enabled: false, port: MOBILE_LINK_INTERNAL_PORT, publicUrl: "", directories: [], devices: [] });');

const addressesStart = '  const addresses = Object.values(networkInterfaces()).flatMap(entries => entries ?? [])';
const addressesEnd = '    .map(entry => `http://${entry.address}:${config.port}`);';
if (!server.includes(addressesStart) || !server.includes(addressesEnd)) throw new Error("Unexpected mobileLink address discovery block; refusing patch.");
const addressBlock = `  const configuredAddress = mobileLinkPublicAddress();
  const addresses = configuredAddress ? [configuredAddress] : Object.values(networkInterfaces()).flatMap(entries => entries ?? [])
    .filter(entry => entry.family === "IPv4" && !entry.internal && /^(10\\.|192\\.168\\.|172\\.(1[6-9]|2\\d|3[01])\\.)/.test(entry.address))
    .sort((left, right) => Number(right.address.startsWith("192.168.")) - Number(left.address.startsWith("192.168.")))
    .map(entry => \`http://\${entry.address}:\${mobileLinkPublicPort}\`);`;
const addressRegex = /  const addresses = Object\.values\(networkInterfaces\(\)\)[\s\S]*?    \.map\(entry => `http:\/\/\$\{entry\.address\}:\$\{config\.port\}`\);/;
if (!addressRegex.test(server)) throw new Error("Could not safely identify address block.");
server = server.replace(addressRegex, addressBlock);
server = server.replace('port: config.port,\n    addresses:', 'port: mobileLinkPublicPort,\n    addresses:');

server = server.replace(
  'const listener = await listen(app, config.port);',
  'const listener = await listen(app, MOBILE_LINK_INTERNAL_PORT);'
);
server = server.replace(
  'const config = getMobileLinkConfig();\n    const replaceListener = value.enabled && (!runtime.listener || config.port !== value.port);',
  'const replaceListener = value.enabled && !runtime.listener;'
);
server = server.replace(
  'if (replaceListener) listener = await listen(app, value.port);',
  'if (replaceListener) listener = await listen(app, MOBILE_LINK_INTERNAL_PORT);'
);
server = server.replace(
  'conf.set("mobileLink", { ...getMobileLinkConfig(), enabled: value.enabled, port: value.port, publicUrl, directories: [...new Set(directories)] });',
  'conf.set("mobileLink", { ...getMobileLinkConfig(), enabled: value.enabled, port: MOBILE_LINK_INTERNAL_PORT, publicUrl, directories: [...new Set(directories)] });'
);
const listenerBind = 'listener.server.listen(port, "0.0.0.0", () => {';
if (!server.includes(listenerBind)) throw new Error("Unexpected mobile-link listener bind; refusing patch.");
server = server.replace(listenerBind, 'listener.server.listen(port, "127.0.0.1", () => {');
if (server === serverOriginal) throw new Error("No server changes were applied.");
if (!server.includes("port: mobileLinkPublicPort") || !server.includes("listen(app, MOBILE_LINK_INTERNAL_PORT)") || !server.includes('listener.server.listen(port, "127.0.0.1"')) {
  throw new Error("Server patch validation failed.");
}

const portInput = '<el-input-number v-model="form.port" :min="1" :max="65535" :precision="0" controlsPosition="right" aria-label="互联端口" />';
if (!web.includes(portInput)) throw new Error("Unexpected device-link port input; refusing patch.");
web = web.replace(portInput, '<el-input-number v-model="form.port" :min="1" :max="65535" :precision="0" controlsPosition="right" :disabled="true" aria-label="互联端口" />');
web = web.replace('<p class="description">通常无需修改。</p>', '<p class="description">由 Docker GUI 的装置互聯 Port 設定；如需更改，請同步調整 Host Port 與 TOONFLOW_MOBILE_LINK_PORT。</p>');
if (web === webOriginal) throw new Error("No frontend changes were applied.");

await writeFile(serverPath, server);
await writeFile(webPath, web);
console.log("Applied Docker device-link patch to upstream source.");
