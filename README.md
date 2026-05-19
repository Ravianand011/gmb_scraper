# gmb-scraper

Google Maps (GMB-style) business profile scraper: Playwright + stealth, SQLite + Drizzle, CLI, optional REST API, JSON/CSV export, photo downloads. **Project root is this `gmb/` folder** (same as plan’s `GMB/` on case-insensitive systems).

## Legal

For **personal or research use only**. Respect [Google Terms of Service](https://policies.google.com/terms) and site policies. Do not use for commercial scraping at scale.

## Requirements

- Node.js 20+
- Windows, macOS, or Linux (Docker VPN sidecar is best supported on **Linux**; Docker Desktop on Windows uses a Linux VM—see Gluetun docs).

## Install (local)

```bash
cd gmb
cp .env.example .env
npm install
npx playwright install chromium
npm run build   # optional; tsx can run TypeScript directly
```

## Environment

| Variable | Description |
|----------|-------------|
| `PROXY_LIST` | Comma-separated HTTP proxies (optional; leave empty when using Docker VPN only) |
| `CONCURRENCY` | Queue parallelism (default `2`) |
| `DB_PATH` | SQLite file (default `./data/gmb.db`) |
| `PHOTOS_DIR` | Photo download root (default `./photos`) |
| `OUTPUT_DIR` | JSON/CSV/failed HTML (default `./output`) |
| `HEADLESS` | `true` / `false` |
| `DELAY_MIN` / `DELAY_MAX` | Human delay bounds (ms) |
| `LOG_LEVEL` | pino level |
| `API_PORT` | REST API port (default `3000`) |

Docker Compose also supports WireGuard variables for Gluetun (see [Gluetun Wiki](https://github.com/qdm12/gluetun-wiki)): `VPN_SERVICE_PROVIDER`, `VPN_TYPE`, `WIREGUARD_PRIVATE_KEY`, `WIREGUARD_ADDRESSES`, `WIREGUARD_PUBLIC_KEY`, `WIREGUARD_ENDPOINT_IP`, `WIREGUARD_ENDPOINT_PORT`, etc.

## CLI

```bash
npx tsx src/cli/index.ts scrape "https://www.google.com/maps?cid=YOUR_CID"
npx tsx src/cli/index.ts scrape --file urls.txt
npx tsx src/cli/index.ts export --format json
npx tsx src/cli/index.ts export --format csv
npx tsx src/cli/index.ts photos --profileId <md5_profile_id>
npx tsx src/cli/index.ts status
npx tsx src/cli/index.ts server
```

Flags: `--concurrency`, `--headless`, `--proxy`, `--no-json` (skip JSON snapshot after scrape).

## Docker + VPN (Gluetun)

Default **`docker-compose.yml`** runs the scraper on the Docker bridge (no VPN) and publishes **`API_PORT`** on the scraper container.

For **WireGuard via Gluetun**, use **`docker-compose.gluetun.yml`** instead (scraper uses `network_mode: service:gluetun`; publish **`API_PORT`** on **gluetun** only). Gluetun’s healthcheck stays **unhealthy** until the tunnel is up—set valid `WIREGUARD_*` in `.env` and check logs: `docker compose -f docker-compose.gluetun.yml logs -f gluetun`.

From `gmb/`:

1. Copy `.env.example` to `.env` and set paths if needed.
2. For VPN: set WireGuard (or provider) variables in `.env`—see Gluetun for your provider.
3. Build and run (pick one):

**No VPN (default):**

```bash
docker compose build
docker compose run --rm scraper scrape "https://www.google.com/maps?cid=YOUR_CID"
```

**With Gluetun:**

```bash
docker compose -f docker-compose.gluetun.yml build
docker compose -f docker-compose.gluetun.yml run --rm scraper scrape "https://www.google.com/maps?cid=YOUR_CID"
```

Data volume `gmb_data` stores `/data` inside Docker (`gmb.db`, `output`, `photos`). With Gluetun, map **`API_PORT`** on the **gluetun** service (see `docker-compose.gluetun.yml`).

The image waits `VPN_WAIT_SECS` (default 12) before starting the CLI so the tunnel can come up.

## REST API

```bash
npx tsx src/api/server.ts
# or
npm run start:api
```

- `GET /health`
- `POST /jobs` body `{ "urls": ["..."] }`
- `GET /jobs`
- `GET /profiles`, `GET /profiles/:id`, `GET /profiles/:id/reviews`, `GET /profiles/:id/photos`
- `POST /export` body `{ "format": "json" | "csv", "profileId": "optional" }`

## Data model (`GmbProfile`)

- `id`: MD5 of canonical URL  
- `basicInfo`: name, categories, address parts, phone, website, coordinates, rating, reviews count, price level, description, open/claimed flags  
- `hours`: regular / holiday / more-hours buckets  
- `photos`, `reviews`, `services`, `products`, `events`, `posts`, `qa`, `attributes`, `courses` arrays (see `src/types/gmb.ts`)

SQLite tables mirror these (`src/db/schema.ts`). Full JSON is stored on `profiles.raw_json`.

## Selectors

Google changes the Maps UI frequently. Update **`src/config/selectors.ts`** only—scrapers should not hard-code selectors elsewhere.

## Migrations

First run uses `ensureTables()` in `src/db/client.ts`. For Drizzle migrations: `npm run db:generate` / `npm run db:push` when you evolve the schema.

## Troubleshooting

- **CAPTCHA / unusual traffic**: logged; failed HTML under `output/failed/`; long backoff in queue on captcha-like errors.
- **Chromium in Docker**: `shm_size` is set to `2gb` in compose.
- **VPN not routing**: verify public IP from inside the scraper container vs host.
