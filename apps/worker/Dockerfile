# Build context is the monorepo root (see docker-compose.yml).
FROM node:20-slim AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/package.json
COPY packages/database/package.json packages/database/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY packages/shared packages/shared
COPY packages/database packages/database
COPY apps/worker apps/worker
COPY tsconfig.base.json ./
RUN pnpm --filter @clipforge/database prisma:generate
RUN pnpm --filter @clipforge/shared build
RUN pnpm --filter @clipforge/worker build

FROM node:20-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /repo
ENV NODE_ENV=production
COPY --from=build /repo /repo
CMD ["node", "apps/worker/dist/index.js"]
