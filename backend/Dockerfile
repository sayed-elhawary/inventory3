FROM node:24-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY . .
RUN mkdir -p /app/uploads && chown -R node:node /app
USER node

EXPOSE 5007
CMD ["npm", "start"]
