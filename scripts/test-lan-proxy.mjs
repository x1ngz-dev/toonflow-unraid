import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const nginx = await readFile(new URL("../docker/nginx.conf", import.meta.url), "utf8");
const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
const entrypoint = await readFile(new URL("../docker-entrypoint.sh", import.meta.url), "utf8");
const chromeWrapper = await readFile(new URL("../docker/chrome-wrapper.sh", import.meta.url), "utf8");

for (const cidr of ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"]) {
  assert.ok(nginx.includes("allow " + cidr + ";"), "missing LAN allowlist " + cidr);
}
assert.ok(nginx.includes("deny all;"));
assert.ok(nginx.includes("proxy_pass http://127.0.0.1:3001;"));
assert.ok(nginx.includes("proxy_set_header Host localhost:3001;"));
assert.ok(nginx.includes("proxy_set_header Origin http://localhost:3001;"));
assert.ok(nginx.includes("proxy_set_header X-Toonflow-Workspace $http_x_toonflow_workspace;"));
assert.ok(nginx.includes('proxy_set_header Accept-Encoding "";'));
assert.ok(nginx.includes("sub_filter_types application/javascript text/javascript application/x-javascript;"));
assert.ok(nginx.includes("sub_filter 'crypto.randomUUID()' 'globalThis.__TOONFLOW_UNRAID_COMPAT__.randomUUID()';"));
assert.ok(nginx.includes("sub_filter 'crypto.subtle.digest(' 'globalThis.__TOONFLOW_UNRAID_COMPAT__.digest(';"));
assert.ok(dockerfile.includes("google-chrome-stable"));
assert.ok(dockerfile.includes("docker/chrome-wrapper.sh"));
assert.ok(chromeWrapper.includes("--no-sandbox"));
assert.ok(chromeWrapper.includes("--disable-setuid-sandbox"));
assert.ok(chromeWrapper.includes("--disable-dev-shm-usage"));
assert.ok(dockerfile.includes("node_22.x"));
assert.ok(dockerfile.includes("enable-server-browser-build.mjs"));
assert.ok(dockerfile.includes("TOONFLOW_ENABLE_SERVER_BROWSER=1"));
assert.ok(dockerfile.includes("TOONFLOW_SERVER_PORT=3001"));
assert.ok(dockerfile.includes("EXPOSE 3000"));
assert.ok(!dockerfile.includes("EXPOSE 3001"));
assert.ok(entrypoint.includes("127.0.0.1:3001"));
assert.ok(entrypoint.includes("nginx -g 'daemon off;'"));
console.log("LAN proxy, remote node crypto compatibility, browser runtime and Kiln prerequisites static tests passed.");
