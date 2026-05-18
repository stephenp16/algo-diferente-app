# padron-api - Microservicio Postgres read-only del padron JCE
#
# Build desde la raiz del monorepo:
#   docker build -f padron-api/Dockerfile -t algo-diferente-padron-api .

# ============================================================
# Stage 1: builder
# ============================================================
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/padron-sdk/package.json ./packages/padron-sdk/
COPY V1.0/package.json ./V1.0/
COPY padron-api/package.json ./padron-api/
COPY apps/mobile/package.json ./apps/mobile/

RUN npm install --workspace=padron-api --include-workspace-root --omit=dev

COPY packages/padron-sdk ./packages/padron-sdk
COPY padron-api ./padron-api

# ============================================================
# Stage 2: runtime
# ============================================================
FROM node:20-alpine AS runtime

RUN apk add --no-cache tini && \
    addgroup -S app && adduser -S app -G app

WORKDIR /app

COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/packages ./packages
COPY --from=builder --chown=app:app /app/padron-api ./padron-api

USER app
WORKDIR /app/padron-api

ENV NODE_ENV=production
ENV PORT=4000
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O- http://127.0.0.1:4000/v1/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
