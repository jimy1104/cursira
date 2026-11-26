# syntax=docker/dockerfile:1.7
# Deep Dive – production image for Azure App Service (Web App for Containers).
# Multi-stage: deps -> build (Next.js standalone) -> tiny runtime.

ARG NODE_VERSION=20

# ---------- 1. dependencies ----------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ---------- 2. build -------------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# `pnpm build` also runs DB migrations; in the image we only compile.
# Migrations run from CI or by hand (see docs/DEPLOY_AZURE.md).
RUN pnpm exec next build

# ---------- 3. runtime -----------------------------------------------------------
FROM node:${NODE_VERSION}-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    LEARN_DATA_DIR=/home/data

RUN addgroup -S -g 1001 nodejs && adduser -S -u 1001 -G nodejs nextjs \
    && mkdir -p /home/data && chown nextjs:nodejs /home/data

COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# SQL for the learning tables, handy for `psql -f` from a debug shell.
COPY --from=builder --chown=nextjs:nodejs /app/lib/learn/progress/migration.sql ./migrations/learn.sql

USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]
