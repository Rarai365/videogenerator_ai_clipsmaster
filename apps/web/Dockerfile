# Build context is the monorepo root (see docker-compose.yml).
FROM node:20-slim AS base
RUN corepack enable
WORKDIR /repo

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY packages/shared packages/shared
COPY apps/web apps/web
COPY tsconfig.base.json ./
RUN pnpm --filter @clipforge/shared build
RUN pnpm --filter @clipforge/web build

FROM nginx:1.27-alpine AS runtime
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
# Templated so API_PROXY_PASS can be overridden per environment at container
# start (nginx's docker-entrypoint runs envsubst on *.template files) -
# Docker Compose's service-name DNS by default; Railway/other platforms
# override this via an env var (see docs/DEPLOYMENT.md#railway).
COPY apps/web/nginx.conf.template /etc/nginx/templates/default.conf.template
ENV API_PROXY_PASS=http://api:4000
EXPOSE 80
