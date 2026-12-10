FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY scripts/build.mjs scripts/public-env.mjs ./scripts/
COPY src ./src
COPY public ./public
COPY index.html tsconfig.json vite.config.ts ./
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_VAPID_PUBLIC_KEY
RUN npm run build

FROM node:24-alpine AS service
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY scripts ./scripts
USER node
CMD ["node","scripts/api.mjs"]

FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
