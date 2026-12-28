# The whole app in one container, for hosting: the backend also serves the built website, so
# both share one address and the login cookie is never a third-party cookie.
# docker-compose.yml is the local setup with nginx and two backends instead.
FROM node:24-alpine AS website
WORKDIR /app
COPY frontend/package*.json ./
RUN npm ci
COPY frontend .
RUN VITE_API_URL=/ npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend .
COPY --from=website /app/dist ./public
USER node
EXPOSE 5001
CMD ["node", "app.js"]
