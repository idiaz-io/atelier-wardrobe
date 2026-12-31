FROM node:20-slim

WORKDIR /app

# Copy package manifests and install dependencies
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Copy server, libraries, public assets, and web frontend
COPY server.js index.html tsconfig.json vite.config.ts firebase-applet-config.json ./
COPY lib ./lib
COPY public ./public
COPY landing ./landing
COPY src ./src
COPY extension ./extension

# Build Vite web SPA bundle into dist/
RUN npm run build

# Remove devDependencies after build to keep container lean
RUN npm prune --omit=dev

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["node", "server.js"]
