# Imagem de producao do back-end (RNF12). Variaveis de ambiente entram so na execucao; a imagem nao leva .env.
FROM node:24-slim AS dependencias
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:24-slim AS construcao
WORKDIR /app
COPY --from=dependencias /app/node_modules ./node_modules
COPY package.json package-lock.json nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:24-slim AS dependencias-producao
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-slim AS execucao
WORKDIR /app
ENV NODE_ENV=production \
    PORTA=3001
COPY --from=dependencias-producao --chown=node:node /app/node_modules ./node_modules
COPY --from=construcao --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORTA+'/api/saude').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main"]
