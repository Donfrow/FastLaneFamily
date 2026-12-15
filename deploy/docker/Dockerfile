FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY dist/ ./dist/
COPY apps/server/ ./apps/server/
COPY packages/game-core/ ./packages/game-core/
COPY node_modules/ws/ ./node_modules/ws/

RUN mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 8443
CMD ["node", "apps/server/index.mjs"]
