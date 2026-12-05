FROM node:22-bookworm-slim

# Toolchain para compilação nativa de fallback do better-sqlite3, se necessário
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Instala dependências ignorando bun.lock (garante Node/npm e binário nativo Linux para Node 22)
COPY package.json ./
RUN npm install --no-audit --no-fund \
  && node -e "import('better-sqlite3').then(m => { const db = new m.default(':memory:'); db.close(); console.log('[DGD BUILD] better-sqlite3 OK'); })"

# Copia o código-fonte e compila frontend (Vite) + servidor (dist/server.mjs)
COPY . .
RUN npm run build \
  && npm prune --omit=dev \
  && mkdir -p /app/data

ENV NODE_ENV=production

EXPOSE 3000

CMD ["node", "dist/server.mjs"]
