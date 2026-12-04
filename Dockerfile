FROM oven/bun:1.4.5

WORKDIR /app

# Official Toonflow server with an Nginx HTTPS loopback proxy and headless Chromium.
# Installing Chromium does not enable Toonflow's server-side Browser Runtime gate.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates chromium curl ffmpeg gosu nginx openssl \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

COPY . .

RUN bun install --frozen-lockfile \
    && bun run build:server \
    && mkdir -p /app/data/workspaces /etc/nginx/certs \
    && chown -R bun:bun /app/data

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data
ENV TOONFLOW_SERVER_PORT=3001
ENV CHROME_BIN=/usr/bin/chromium
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

EXPOSE 8443

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD curl -kfsS https://127.0.0.1:8443/ >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
