FROM node:24.24.0-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY dist/ ./dist/
COPY apps/server/ ./apps/server/
COPY packages/game-core/ ./packages/game-core/

RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8443
CMD ["node", "apps/server/index.mjs"]
