# Stage 1: Build Angular App
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json .npmrc ./
# @2026-p4-fe/ui comes from GitHub Packages, which always requires a token.
# The token is mounted only for this step and never lands in an image layer.
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci
COPY . .
RUN npm run build --configuration production

# Stage 2: Serve with Nginx
FROM nginx:1.27-alpine
COPY --from=build /app/dist/*/browser /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 4200
CMD ["nginx", "-g", "daemon off;"]
