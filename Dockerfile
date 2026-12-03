FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev --no-audit --no-fund
COPY . .
RUN --mount=type=cache,target=/root/.npm npm run build:aws && npm prune --omit=dev --offline --no-audit
FROM node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY --from=build /app/dist ./dist
COPY migrations/postgres ./migrations/postgres
COPY infra/aws/rds-ca.pem ./rds-ca.pem
RUN chmod -R a+rX public migrations && chmod 0444 rds-ca.pem
USER node
CMD ["node", "dist/server.mjs"]
