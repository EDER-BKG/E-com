FROM node:22-bookworm-slim AS build

WORKDIR /workspace
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY . .
RUN DATABASE_URL="postgresql://build:build@localhost:5432/build?schema=public" pnpm --filter @laboutik/api prisma:generate:container
RUN pnpm --filter @laboutik/api build

FROM node:22-bookworm-slim AS runtime

WORKDIR /workspace
ENV NODE_ENV=production
ENV PORT=3001
ENV UPLOAD_DIR=/workspace/apps/api/uploads
RUN apt-get update \
  && apt-get install -y --no-install-recommends gosu openssl \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable

COPY --from=build /workspace/package.json ./package.json
COPY --from=build /workspace/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/api/package.json ./apps/api/package.json
COPY --from=build /workspace/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /workspace/apps/api/dist ./apps/api/dist
COPY --from=build /workspace/apps/api/prisma ./apps/api/prisma
RUN mkdir -p /workspace/apps/api/uploads && chown node:node /workspace/apps/api/uploads
COPY apps/api/docker-entrypoint.sh /usr/local/bin/api-entrypoint
RUN chmod +x /usr/local/bin/api-entrypoint

WORKDIR /workspace/apps/api
EXPOSE 3001
ENTRYPOINT ["/usr/local/bin/api-entrypoint"]
CMD ["node", "dist/main.js"]
