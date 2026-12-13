FROM node:22-bookworm-slim AS build

WORKDIR /workspace
RUN corepack enable

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile

COPY . .
ARG API_INTERNAL_URL=http://127.0.0.1:3001
ARG NEXT_PUBLIC_WHATSAPP_NUMBER=
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
ENV NEXT_PUBLIC_WHATSAPP_NUMBER=${NEXT_PUBLIC_WHATSAPP_NUMBER}
RUN pnpm --filter @laboutik/web build

FROM node:22-bookworm-slim AS runtime

WORKDIR /workspace
ENV NODE_ENV=production
ENV PORT=3000
RUN corepack enable

COPY --from=build /workspace/package.json ./package.json
COPY --from=build /workspace/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /workspace/node_modules ./node_modules
COPY --from=build /workspace/apps/web/package.json ./apps/web/package.json
COPY --from=build /workspace/apps/web/node_modules ./apps/web/node_modules
COPY --from=build /workspace/apps/web/.next ./apps/web/.next
COPY --from=build /workspace/apps/web/next.config.ts ./apps/web/next.config.ts
RUN chown -R node:node /workspace/apps/web/.next

WORKDIR /workspace/apps/web
USER node
EXPOSE 3000
CMD ["pnpm", "start"]
