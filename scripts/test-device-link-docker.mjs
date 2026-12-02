import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const dockerfile = await readFile(new URL("../Dockerfile", import.meta.url), "utf8");
const nginx = await readFile(new URL("../docker/nginx.conf", import.meta.url), "utf8");
const patch = await readFile(new URL("./patch-mobile-link-docker.mjs", import.meta.url), "utf8");

assert.match(dockerfile, /TOONFLOW_MOBILE_LINK_HOST=/);
assert.match(dockerfile, /TOONFLOW_MOBILE_LINK_PORT=43123/);
assert.match(dockerfile, /EXPOSE 3000 43123/);
assert.match(dockerfile, /bun \/app\/scripts\/patch-mobile-link-docker\.mjs/);
assert.match(nginx, /listen 43123;/);
assert.match(nginx, /proxy_pass http:\/\/127\.0\.0\.1:43124;/);
assert.match(nginx, /deny all;/);
assert.match(patch, /TOONFLOW_MOBILE_LINK_HOST/);
assert.match(patch, /TOONFLOW_MOBILE_LINK_PORT/);
assert.match(patch, /MOBILE_LINK_INTERNAL_PORT = 43124/);
assert.match(patch, /listener\.server\.listen\(port, "127\.0\.0\.1"/);
assert.match(patch, /:disabled="true"/);
console.log("Docker device-link static tests passed.");
