# Stage 1: Base dependencies
FROM node:22-alpine AS base
WORKDIR /code
COPY package.json package-lock.json ./

# Stage 2: Development target
FROM base AS development
RUN npm ci
COPY . .
RUN sed -i 's/\r$//' entrypoint.sh && chmod +x entrypoint.sh
ENTRYPOINT ["./entrypoint.sh"]
CMD ["npm", "run", "start:dev"]

# Stage 3: Build production artifacts
FROM base AS builder
RUN npm ci
COPY . .
RUN npm run build

# Stage 4: Hardened production runtime (non-root)
FROM node:22-alpine AS production
WORKDIR /code
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /code/dist ./dist
COPY wait-for-db.js entrypoint.sh ./
RUN sed -i 's/\r$//' entrypoint.sh && chmod +x entrypoint.sh && chown -R node:node /code
USER node
EXPOSE 3009
ENTRYPOINT ["./entrypoint.sh"]
CMD ["node", "dist/main"]
