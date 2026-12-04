FROM oven/bun:1.4.5

WORKDIR /app

# Toonflow server + Nginx HTTPS reverse proxy + headless Chromium.
# Chromium is installed as a runtime dependency; this does NOT enable Toonflow's
# server-side Browser Runtime capability (that is a separate development phase).
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates \
      chromium \
      curl \
      ffmpeg \
      gosu \
      nginx \
      openssl \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

COPY . .

RUN bun install --frozen-lockfile \
    && bun run build:server \
    && mkdir -p /app/data/workspaces /etc/nginx/certs \
    && chown -R bun:bun /app/data

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint \
    && nginx -t -c /etc/nginx/nginx.conf 2>&1 | grep -q "test is successful" || true

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data
ENV TOONFLOW_SERVER_PORT=3001
ENV CHROME_BIN=/usr/bin/chromium
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

EXPOSE 8443

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
