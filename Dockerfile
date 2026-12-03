FROM oven/bun:1.4.5

WORKDIR /app

# Chrome is the browser engine used by Toonflow's existing Puppeteer browser host.
# Node.js 22 is required by the official TrumanMap/Kiln runtime.
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg gosu nginx curl gnupg \
    && install -d -m 0755 /etc/apt/keyrings \
    && curl -fsSL https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor --yes -o /etc/apt/keyrings/google-chrome.gpg \
    && curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key | gpg --dearmor --yes -o /etc/apt/keyrings/nodesource.gpg \
    && echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/google-chrome.gpg] https://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" > /etc/apt/sources.list.d/nodesource.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends google-chrome-stable nodejs \
    && node -e 'const [major,minor]=process.versions.node.split(".").map(Number); if(major<22 || (major===22 && minor<2)) process.exit(1)' \
    && google-chrome-stable --version \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

COPY . .

RUN bun install --frozen-lockfile

# Build the official upstream server with one guarded, opt-in platform capability
# patch. Restore the upstream source immediately; no source fork is carried forward.
RUN cp apps/server/src/lib/platform.ts /tmp/toonflow-platform.ts \
    && bun scripts/enable-server-browser-build.mjs \
    && bun run build:server \
    && cp /tmp/toonflow-platform.ts apps/server/src/lib/platform.ts \
    && rm /tmp/toonflow-platform.ts \
    && mkdir -p build/server/pluginResources/trumanMap data/workspaces/myProject \
    && printf '%s\\n' '{"private":true,"type":"module","dependencies":{"@instruktlabs/kiln":"1.6.0"}}' > build/server/pluginResources/trumanMap/package.json \
    && (cd build/server/pluginResources/trumanMap && bun install --production --ignore-scripts --no-progress) \
    && chown -R bun:bun build/server/pluginResources data

COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
COPY docker/nginx.conf /etc/nginx/nginx.conf
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint \
    && nginx -t

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data
ENV TOONFLOW_SERVER_PORT=3001
ENV TOONFLOW_ENABLE_SERVER_BROWSER=1

EXPOSE 3000

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
