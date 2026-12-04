FROM oven/bun:1.4.5

WORKDIR /app

# Official Toonflow server plus the minimum Unraid-facing HTTPS proxy runtime.
# No Chromium or application-source feature patches are added here.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates curl ffmpeg gosu nginx openssl \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

COPY . .

RUN bun install --frozen-lockfile \
    && bun run build:server \
    && mkdir -p /app/data/workspaces /etc/nginx/certs

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data
ENV TOONFLOW_SERVER_PORT=3001

EXPOSE 8443

HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD curl -kfsS https://127.0.0.1:8443/ >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
