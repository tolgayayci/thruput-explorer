# Thruput Explorer: one image with the API server and the built web app.
#   docker build -t thruput-explorer .
#   docker run -p 8080:8080 thruput-explorer                                   # Futurenet
#   docker run -p 8080:8080 --add-host=host.docker.internal:host-gateway \
#     thruput-explorer --rpc-url http://host.docker.internal:9545               # local devnet

FROM node:24-alpine AS build
WORKDIR /src
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/kontur/package.json packages/kontur/
RUN pnpm install --frozen-lockfile
COPY packages packages
COPY apps apps
RUN pnpm --filter @tx/web build \
 && pnpm --filter @tx/server deploy --prod --legacy /out/server

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0
COPY --from=build /out/server apps/server
COPY --from=build /src/apps/web/dist apps/web/dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1
ENTRYPOINT ["node", "apps/server/src/main.ts"]
