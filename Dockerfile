# syntax=docker/dockerfile:1.7
#
# Production multi-stage Dockerfile for LogiX-Frontend (Next.js 16 standalone).
# Build context: LogiX-Frontend repository root.
#
# Example (AKS / same-origin Ingress):
#   docker build -t logix/frontend:dev .
#
# Example (local standalone hitting gateway on localhost:3000):
#   docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1 -t logix/frontend:local .

ARG NODE_VERSION=22
ARG PNPM_VERSION=11.9.0

# ---------------------------------------------------------------- base
FROM node:${NODE_VERSION}-bookworm-slim AS base
ARG PNPM_VERSION
ENV CI=true \
    PNPM_HOME=/pnpm \
    npm_config_store_dir=/pnpm/store
ENV PATH=$PNPM_HOME:$PATH
RUN npm install -g pnpm@${PNPM_VERSION} \
 && pnpm config set minimum-release-age 0
WORKDIR /app

# ---------------------------------------------------------------- deps
FROM base AS deps
# Build toolchain for better-sqlite3 native compilation fallback when no prebuild matches.
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ \
 && rm -rf /var/lib/apt/lists/*
# pnpm-workspace.yaml is required so pnpm v11 honors allowBuilds for better-sqlite3.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=cache,target=/pnpm/store \
    pnpm install --frozen-lockfile --config.minimum-release-age=0

# --------------------------------------------------------------- build
FROM deps AS build
COPY . .

# Public build-time vars (inlined into client JS bundles during next build).
# Defaults target same-origin routing behind Kubernetes/AKS Ingress.
ARG NEXT_PUBLIC_API_URL=/api/v1
ARG NEXT_PUBLIC_WS_URL=
ARG NEXT_PUBLIC_SHOW_TOOL_RESULTS=false
ARG NEXT_PUBLIC_ENABLE_A2UI=true
ARG NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL=/api/copilotkit

ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_PUBLIC_WS_URL=${NEXT_PUBLIC_WS_URL} \
    NEXT_PUBLIC_SHOW_TOOL_RESULTS=${NEXT_PUBLIC_SHOW_TOOL_RESULTS} \
    NEXT_PUBLIC_ENABLE_A2UI=${NEXT_PUBLIC_ENABLE_A2UI} \
    NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL=${NEXT_PUBLIC_COPILOTKIT_RUNTIME_URL} \
    NEXT_TELEMETRY_DISABLED=1 \
    COPILOTKIT_TELEMETRY_DISABLED=true \
    DO_NOT_TRACK=1

RUN pnpm build

# Build-time smoke test: verify standalone server entrypoint and native better-sqlite3 addon.
RUN cd /app/.next/standalone \
 && test -f server.js \
 && node -e "const Database = require('better-sqlite3'); const db = new Database(':memory:'); const row = db.prepare('SELECT 1 AS ok').get(); if (row.ok !== 1) process.exit(1); db.close();"

# ------------------------------------------------------------- runtime
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
# ca-certificates is required for outbound HTTPS calls (e.g., OSRM in /api/routes/geometry).
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3009 \
    HOSTNAME=0.0.0.0 \
    NEXT_TELEMETRY_DISABLED=1 \
    COPILOTKIT_TELEMETRY_DISABLED=true \
    DO_NOT_TRACK=1 \
    COPILOTKIT_SQLITE_PATH=/app/.data/threads.db

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

# Writable directory for CopilotKit SQLite runner (mount Azure Disk PVC here with fsGroup: 1000).
RUN mkdir -p /app/.data && chown -R node:node /app/.data

USER node
EXPOSE 3009

HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3009) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.js"]
