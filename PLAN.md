# GMB Profile Scraper — Project plan (local copy)

This folder (`gmb/`, same as plan’s `GMB/` on case-insensitive systems) is the **only** project root: source, Docker, VPN compose, DB, outputs, and docs live here.

## Goals

- Scrape Google Maps business profiles (info, hours, photos, reviews, services, products, events, posts, Q&A, attributes, courses) with Playwright + stealth.
- SQLite + Drizzle; optional PostgreSQL later via `DATABASE_URL`.
- CLI (Commander), optional Express API, exports (JSON/CSV), photo downloads.
- **Docker + Gluetun**: run from this directory; scraper uses `network_mode: service:gluetun` so egress is VPN.

## Commands

```bash
cd gmb
npm install
npx playwright install chromium
```

```bash
npx tsx src/cli/index.ts scrape "https://www.google.com/maps?cid=..."
```

```bash
docker compose run --rm scraper npx tsx src/cli/index.ts scrape "https://www.google.com/maps?cid=..."
```

## Layout

- `src/` — browser, scrapers, db, queue, export, api, cli, types, utils, `config/selectors.ts`
- `data/` — mounted DB, exports in Docker (`DB_PATH`, `OUTPUT_DIR`, `PHOTOS_DIR`)
- `Dockerfile`, `docker-compose.yml`, `.env.vpn` (gitignored) for VPN secrets

## Legal

For personal/research use. Respect Google’s Terms of Service and robots.txt. Do not use for commercial scraping at scale.
