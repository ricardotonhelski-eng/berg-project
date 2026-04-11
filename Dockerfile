FROM node:22-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN npm run prisma:generate && npm run build && npm prune --omit=dev

EXPOSE 3333

CMD ["node", "dist/server.js"]

