FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY index.html ./
COPY css ./css
COPY js ./js
COPY server ./server
USER node
EXPOSE 3000
# Applies migrations and loads the catalogue/accounts (idempotent), then starts the server.
CMD ["sh", "-c", "node server/migrate.js && node server/seed.js && node server/index.js"]
