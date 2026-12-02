import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const nginx = await readFile(new URL("../docker/nginx.conf", import.meta.url), "utf8");
const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
const entrypoint = await readFile(new URL("../docker-entrypoint.sh", import.meta.url), "utf8");

for (const cidr of ["10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7"]) {
  assert.ok(nginx.includes(`allow ${cidr};`), `missing LAN allowlist ${cidr}`);
}
assert.match(nginx, /deny all;/);
assert.match(nginx, /proxy_pass http:\/\/127\.0\.0\.1:3001/);
assert.match(nginx, /proxy_set_header Host localhost:3001;/);
assert.match(nginx, /proxy_set_header Origin http:\/\/localhost:3001;/);
assert.match(nginx, /proxy_set_header X-Toonflow-Workspace \$http_x_toonflow_workspace;/);
assert.match(dockerfile, /nginx/);
assert.match(dockerfile, /TOONFLOW_SERVER_PORT=3001/);
assert.match(dockerfile, /EXPOSE 3000/);
assert.doesNotMatch(dockerfile, /EXPOSE 3001/);
assert.match(entrypoint, /127\.0\.0\.1:3001/);
assert.match(entrypoint, /nginx -g 'daemon off;'/);
console.log("LAN proxy static tests passed.");
