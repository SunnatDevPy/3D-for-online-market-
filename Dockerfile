# ---- Stage 1: Build Vite production bundle ----
FROM node:22-alpine AS builder
WORKDIR /build

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts index.html admin.html ./
COPY src ./src
COPY public ./public
COPY server ./server

RUN npm run build

# ---- Stage 2: Minimal, non-root, read-only runtime ----
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8085 \
    TRUST_PROXY=1 \
    SHOP_DATA=/data/products

RUN addgroup -g 10001 -S oka3d \
    && adduser -u 10001 -S -G oka3d -H -s /sbin/nologin oka3d \
    && mkdir -p /data/products \
    && chown -R 10001:10001 /data

# Application code & built bundle are owned by root (immutable to runtime user 10001)
COPY --from=builder --chown=root:root /build/dist ./dist
COPY --from=builder --chown=root:root /build/server ./server

USER 10001:10001
EXPOSE 8085

HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8085/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.mjs"]
