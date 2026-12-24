FROM oven/bun:1.5.0-slim AS bun

FROM node:22.22.0-bookworm-slim AS build
WORKDIR /app
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s /usr/local/bin/bun /usr/local/bin/bunx

COPY bun.lock package.json ./
RUN bun install --frozen-lockfile

COPY . .
ENV NODE_ENV=production
RUN bun run build && bun run compile

FROM oven/bun:1.5.0-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/build/client /app/build/client
COPY --from=build /app/public /app/public
# The social card renderer reads these at run time (app/server/og.server.ts).
COPY --from=build /app/node_modules/@fontsource/inter/files/inter-latin-[46789]00-normal.woff2 /app/node_modules/@fontsource/inter/files/
COPY --from=build /app/dist/server /app/server

CMD ["/app/server"]
