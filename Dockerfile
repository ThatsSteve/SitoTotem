# Totem configurator: the pages and the server for configuration codes, in one small image.
# No packages are installed: Node has SQLite and the encryption built in.
#   docker build -t totem-configurator .
#   docker run -p 8080:8080 -e TOTEM_DB_KEY=... -v totem-data:/data totem-configurator
FROM node:24-alpine

ENV NODE_ENV=production \
    PORT=8080 \
    STORAGE_DIR=/data
WORKDIR /app

# only what is served and the server; everything else stays out (see .dockerignore)
COPY --chown=node:node package.json index.html ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node data ./data
COPY --chown=node:node server ./server

RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
USER node
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1

CMD ["node", "server/server.mjs"]
