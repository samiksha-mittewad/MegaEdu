FROM node:22-bookworm-slim AS workspace
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@10.28.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
RUN pnpm install --frozen-lockfile

FROM workspace AS backend
COPY --chown=node:node apps/backend/ apps/backend/
RUN pnpm db:generate && pnpm --filter @megas/backend build \
    && mkdir -p /app/storage/documents /app/storage/media \
    && chown -R node:node /app/storage
WORKDIR /app/apps/backend
USER node
EXPOSE 4000
CMD ["node", "dist/server.js"]

FROM workspace AS frontend
COPY --chown=node:node apps/frontend/ apps/frontend/
ARG API_URL=http://backend:4000
ENV API_URL=${API_URL}
RUN pnpm --filter @megas/frontend build && chown -R node:node apps/frontend/.next
WORKDIR /app/apps/frontend
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0"]
