# Build context is the repo root (bun workspaces resolve against the root lockfile) —
# build with: docker build -f server/Dockerfile .
FROM oven/bun:1 AS base
WORKDIR /app

# Installs against every workspace's package.json so the root bun.lock resolves correctly,
# without copying application source — keeps this layer cached across code-only changes.
FROM base AS deps
COPY package.json bun.lock ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json
RUN bun install --frozen-lockfile --production

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/server/node_modules ./server/node_modules
COPY server ./server
WORKDIR /app/server
EXPOSE 3001
CMD ["bun", "run", "start"]
