ARG NODE_VERSION=26.15.1

FROM node:${NODE_VERSION}-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS base
RUN apk add --no-cache libc6-compat
RUN npm install -g pnpm@12.29.0 turbo@2.11.16

FROM base AS pruner
WORKDIR /app
COPY . .
RUN turbo prune @portfolio/cms --docker

FROM base AS installer
WORKDIR /app
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile --ignore-scripts

FROM base AS builder
WORKDIR /app
COPY --from=installer /app/node_modules ./node_modules
COPY --from=pruner /app/out/full/ .
COPY tsconfig.base.json ./tsconfig.base.json
COPY --from=pruner /app/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /app/out/pnpm-workspace.yaml ./pnpm-workspace.yaml
RUN pnpm install --frozen-lockfile
# config.ts refuses to start without production secrets; the build only compiles, it never connects.
ENV BUILD_STANDALONE=1 PAYLOAD_SKIP_ENV_CHECK=1 NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @portfolio/cms run build

FROM node:${NODE_VERSION}-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS runner
WORKDIR /app
# The server needs only node; npm would bring its own dependencies along.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx && apk add --no-cache libc6-compat && addgroup -S cms && adduser -S cms -G cms && mkdir -p /data/media && chown cms:cms /data/media
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
# Docker sets HOSTNAME to the container id, which Next's standalone server would bind to exclusively.
ENV HOSTNAME=0.0.0.0
ENV MEDIA_DIR=/data/media
# Longer than the 90 seconds Traefik keeps an idle connection, otherwise it can send a request into one that closes at that moment.
ENV KEEP_ALIVE_TIMEOUT=95000
COPY --from=builder --chown=cms:cms /app/apps/cms/.next/standalone ./
COPY --from=builder --chown=cms:cms /app/apps/cms/.next/static ./apps/cms/.next/static
ARG APP_VERSION=unknown
ARG GIT_SHA=unknown
ENV APP_VERSION=$APP_VERSION GIT_SHA=$GIT_SHA
USER cms
EXPOSE 3000
CMD ["node", "apps/cms/server.js"]
