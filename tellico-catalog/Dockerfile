FROM node:22-alpine AS base
WORKDIR /code
COPY package.json package-lock.json* ./

FROM base AS development
RUN npm ci
COPY . .
CMD ["npm", "run", "start:dev"]

FROM base AS builder
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS production
WORKDIR /code
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=builder /code/dist ./dist
RUN chown -R node:node /code
USER node
EXPOSE 3010
CMD ["node", "dist/main"]
