FROM node:24-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs ./
COPY data ./data
COPY src ./src
COPY public ./public

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "server.mjs"]
