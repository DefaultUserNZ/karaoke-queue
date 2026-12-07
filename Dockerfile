# Karaoke request queue — server only (no dependencies to install).
FROM node:22-alpine
WORKDIR /app
COPY server.js indexer.js ./
COPY public ./public
ENV NODE_ENV=production \
    IN_DOCKER=1 \
    PORT=8080 \
    DATA_DIR=/data \
    KARAOKE_ROOTS=/songs
# /songs: your karaoke files (mount read-only). /data: queue, settings, logo, song index.
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 8080
USER node
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/api/info >/dev/null || exit 1
CMD ["node", "server.js"]
