# ---------- stage 1: build ----------
FROM node:20-alpine AS build
WORKDIR /app

# Public API origin is baked in at build time (Vite inlines import.meta.env)
ARG VITE_API_URL=""
ARG VITE_SOCKET_URL=""
ARG VITE_LOCALITY_ROOM="locality:chennai"
ARG VITE_MAX_IMAGE_MB="8"
ARG VITE_MAX_AUDIO_MB="15"
ARG VITE_NOMINATIM_URL="https://nominatim.openstreetmap.org"
ARG VITE_TILE_URL="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
ENV VITE_API_URL=$VITE_API_URL \
    VITE_SOCKET_URL=$VITE_SOCKET_URL \
    VITE_LOCALITY_ROOM=$VITE_LOCALITY_ROOM \
    VITE_MAX_IMAGE_MB=$VITE_MAX_IMAGE_MB \
    VITE_MAX_AUDIO_MB=$VITE_MAX_AUDIO_MB \
    VITE_NOMINATIM_URL=$VITE_NOMINATIM_URL \
    VITE_TILE_URL=$VITE_TILE_URL

COPY package.json ./
RUN npm install --no-audit --no-fund

COPY . .
RUN npm run build

# ---------- stage 2: serve ----------
FROM nginx:1.27-alpine AS serve
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -q --spider http://localhost/ || exit 1
CMD ["nginx", "-g", "daemon off;"]
