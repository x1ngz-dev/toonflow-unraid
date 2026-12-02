FROM oven/bun:1.4.5

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg gosu nginx curl \
    && rm -rf /var/lib/apt/lists/* \
    && rm -f /etc/nginx/sites-enabled/default

COPY . .

RUN bun install --frozen-lockfile

RUN bun /app/scripts/patch-mobile-link-docker.mjs \
    && bun run build:server \
    && mkdir -p data/workspaces/myProject \
    && chown -R bun:bun data

COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
COPY docker/nginx.conf /etc/nginx/nginx.conf
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint \
    && nginx -t

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data
ENV TOONFLOW_SERVER_PORT=3001
ENV TOONFLOW_MOBILE_LINK_HOST=
ENV TOONFLOW_MOBILE_LINK_PORT=43123

EXPOSE 3000 43123

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
