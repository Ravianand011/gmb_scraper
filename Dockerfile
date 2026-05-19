# Build stage: Playwright base includes Chromium system deps
FROM mcr.microsoft.com/playwright:v1.60.0-jammy

WORKDIR /app

# Native better-sqlite3 build (Node 24 in this image has no prebuilt binary yet)
RUN apt-get update \
  && apt-get install -y --no-install-recommends build-essential python3 \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN npm ci

COPY tsconfig.json drizzle.config.ts ./
COPY src ./src

RUN npm run build

COPY scripts/docker-entrypoint.sh /docker-entrypoint.sh
RUN sed -i 's/\r$//' /docker-entrypoint.sh && chmod +x /docker-entrypoint.sh

ENV NODE_ENV=production
ENV DB_PATH=/data/gmb.db
ENV OUTPUT_DIR=/data/output
ENV PHOTOS_DIR=/data/photos
ENV LOG_LEVEL=info

VOLUME ["/data"]

ENTRYPOINT ["/docker-entrypoint.sh"]
CMD ["status"]
