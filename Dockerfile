# syntax=docker/dockerfile:1
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS base
WORKDIR /app

# Base de datos sin vulnerabilidades altas o críticas conocidas. gosu viene
# compilado con una versión de Go vulnerable, así que se sustituye por su-exec,
# que se usa igual.
FROM postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 AS basedatos
RUN apk upgrade --no-cache && apk add --no-cache su-exec
# Se borra en una capa propia para que el análisis registre que el binario ya no existe.
RUN rm /usr/local/bin/gosu
RUN printf '#!/bin/sh\nexec su-exec "$@"\n' > /usr/local/bin/gosu && chmod 755 /usr/local/bin/gosu

FROM base AS dependencias
COPY package.json pnpm-lock.yaml ./
RUN npm install --global --ignore-scripts --no-audit --no-fund "$(node -p 'require("./package.json").packageManager')"

FROM dependencias AS compilacion
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --store-dir=/pnpm/store
COPY tsconfig*.json playwright.config.ts ./
COPY api/ api/
COPY datos/ datos/
COPY scripts/ scripts/
COPY src/ src/
COPY pruebas/ pruebas/
COPY investigacion/propuestas-fase-9.json ./investigacion/
RUN pnpm build && rm -r dist/pruebas dist/compilado/calculadora.integracion.js

FROM dependencias AS produccion
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile --ignore-scripts --store-dir=/pnpm/store

FROM base AS comun
# Actualiza los paquetes afectados por CVE-2026-124747 en la base fijada.
RUN apk upgrade --no-cache busybox busybox-binsh ssl_client
# Las dependencias ya están resueltas. El servidor no instala paquetes.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn-* \
    && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production PGHOST=postgres PGPORT=5432
COPY --from=produccion /app/node_modules ./node_modules
COPY package.json ./
COPY api/base.ts api/contrato.ts api/categorias.ts api/cwe.ts api/hallazgos.ts ./api/
COPY datos/listas.ts ./datos/
USER node

# Esta etapa puede preparar una base nueva sin incluir las semillas en el servidor.
FROM comun AS inicializar
COPY api/ ./api/
COPY datos/top10/ ./datos/top10/
COPY investigacion/revision-owasp.json ./investigacion/
COPY scripts/importar-hallazgos.ts ./scripts/
CMD ["sh", "-ec", "node api/preparar.ts && node api/cargar-pilotos.ts && node scripts/importar-hallazgos.ts"]

FROM comun AS aplicacion
ENV API_HOST=0.0.0.0 PORT=3100
COPY api/aplicacion.ts api/exportar.ts api/proteccion.ts api/servidor.ts ./api/
COPY --from=compilacion /app/dist/ ./dist/
EXPOSE 3100
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/api/categorias',{signal:AbortSignal.timeout(3500)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "api/servidor.ts"]
