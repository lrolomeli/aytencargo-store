FROM node:22-alpine

RUN corepack enable
WORKDIR /app

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN pnpm install --frozen-lockfile --filter @aytencargo/store-api...

COPY apps/api apps/api
RUN pnpm --filter @aytencargo/store-api build

WORKDIR /app/apps/api
COPY apps/api/src/db/migrations ./migrations

ENV NODE_ENV=production
ENV MIGRATIONS_DIR=/app/apps/api/migrations
EXPOSE 3003

CMD ["node", "dist/server.js"]
