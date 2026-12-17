FROM node:24-bookworm-slim AS build
WORKDIR /srv
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY server.js ./
COPY test/ test/
RUN npm test

FROM node:24-bookworm-slim
WORKDIR /srv
ENV NODE_ENV=production HOST=0.0.0.0
COPY --from=build /srv/node_modules ./node_modules
COPY --from=build /srv/package.json /srv/server.js ./
USER node
EXPOSE 8080
CMD ["node", "server.js"]
