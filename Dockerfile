FROM oven/bun:1.4.5

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg gosu \
    && rm -rf /var/lib/apt/lists/*

COPY . .

# ACT: 保留工作区与依赖以兼容运行时动态加载；需要缩减镜像时再拆分构建阶段。
RUN bun install --frozen-lockfile

RUN bun run build:server \
    && mkdir -p data/workspaces/myProject \
    && chown -R bun:bun data

COPY docker-entrypoint.sh /usr/local/bin/toonflow-entrypoint
RUN chmod 0755 /usr/local/bin/toonflow-entrypoint

ENV NODE_ENV=production
ENV TOONFLOW_DATA_DIR=/app/data

EXPOSE 3000

ENTRYPOINT ["/usr/local/bin/toonflow-entrypoint"]
CMD ["bun", "build/server/index.js"]
