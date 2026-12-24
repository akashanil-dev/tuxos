FROM caddy:2.10.2 AS proxy
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=proxy /usr/bin/caddy /usr/bin/caddy
COPY . .
USER 996:989
ENV HOME=/tmp
CMD ["node","api/src/server.ts"]
