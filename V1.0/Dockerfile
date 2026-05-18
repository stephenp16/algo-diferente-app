# V1.0 backend - Algo Diferente
#
# Build desde la raiz del monorepo (necesita ver packages/ y workspace config):
#   docker build -f V1.0/Dockerfile -t algo-diferente-v1 .
#
# Multi-stage para imagen final pequena (~150 MB en lugar de ~1 GB).

# ============================================================
# Stage 1: builder - instala deps con devDependencies si hicieran falta
# ============================================================
FROM node:20-alpine AS builder

WORKDIR /app

# Copiar configuracion de workspace + manifests para aprovechar layer cache
COPY package.json package-lock.json* ./
COPY packages/padron-sdk/package.json ./packages/padron-sdk/
COPY V1.0/package.json ./V1.0/
COPY padron-api/package.json ./padron-api/
COPY apps/mobile/package.json ./apps/mobile/

# Instalar solo deps de V1.0 (y su workspace dep padron-sdk).
# --workspaces=false desactiva el comportamiento default; usamos --include-workspace-root
# para que respete los hoisting reglas del monorepo.
RUN npm install --workspace=V1.0 --include-workspace-root --omit=dev

# Copiar el codigo de V1.0 + padron-sdk (la unica workspace dep)
COPY packages/padron-sdk ./packages/padron-sdk
COPY V1.0 ./V1.0

# ============================================================
# Stage 2: runtime - imagen minima, solo lo necesario para correr
# ============================================================
FROM node:20-alpine AS runtime

# Tini para reapeo de signals (PID 1 issue en containers)
RUN apk add --no-cache tini && \
    addgroup -S app && adduser -S app -G app

WORKDIR /app

# Copiar node_modules y codigo del builder
COPY --from=builder --chown=app:app /app/node_modules ./node_modules
COPY --from=builder --chown=app:app /app/packages ./packages
COPY --from=builder --chown=app:app /app/V1.0 ./V1.0

# El directorio uploads/ no se monta - en S3 mode no se usa; en local mode
# es ephemeral por diseño (no persiste entre deploys).
RUN mkdir -p /app/V1.0/uploads && chown -R app:app /app/V1.0/uploads

USER app
WORKDIR /app/V1.0

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

# Healthcheck contra /healthz (sin DB)
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O- http://127.0.0.1:3000/healthz || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "server.js"]
