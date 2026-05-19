import "dotenv/config";
import cors from "cors";
import express from "express";
import { eq } from "drizzle-orm";
import { createBrowser, scrapeProfile } from "../scrapers";
import { ensureTables, getDb } from "../db/client";
import { persistProfile } from "../db/persist";
import { profiles } from "../db/schema";
import { exportToJson } from "../export/toJson";
import { logger } from "../utils/logger";
import { profileFromRow, profileListItem } from "./responses";
import type { GmbProfile } from "../types/gmb";
import { placeKeyFromMapsUrl, profileIdFromMapsUrl } from "../utils/mapsUrl";

interface Job {
  id: string;
  urls: string[];
  status: "queued" | "running" | "done" | "failed";
  error?: string;
  /** Set after scrape completes — use GET /profiles/:profileId */
  profileIds?: string[];
  placeNames?: string[];
}

/** Accepts Postman bodies: { "urls": [...] }, { "url": "..." }, or { "urls": "..." }. */
function parseJobUrls(body: unknown): string[] | undefined {
  if (!body || typeof body !== "object") return undefined;
  const b = body as { urls?: unknown; url?: unknown };
  const out: string[] = [];

  if (typeof b.url === "string" && b.url.trim()) out.push(b.url.trim());
  if (typeof b.urls === "string" && b.urls.trim()) out.push(b.urls.trim());
  if (Array.isArray(b.urls)) {
    for (const u of b.urls) {
      if (typeof u === "string" && u.trim()) out.push(u.trim());
    }
  }
  return out.length ? out : undefined;
}

const jobs = new Map<string, Job>();

/** One in-flight scrape per profile id (duplicate /scrape calls share the same promise). */
const scrapeInflight = new Map<string, Promise<GmbProfile>>();

function parseScrapeUrl(req: express.Request): string | undefined {
  const q = typeof req.query.url === "string" ? req.query.url.trim() : "";
  if (q) return q;
  return parseJobUrls(req.body)?.[0];
}

function wantsCachedOnly(req: express.Request): boolean {
  const q = req.query.cached;
  return q === "1" || q === "true" || q === "yes";
}

async function scrapeAndPersist(url: string): Promise<GmbProfile> {
  const profileId = profileIdFromMapsUrl(url);
  const existing = scrapeInflight.get(profileId);
  if (existing) return existing;

  const work = (async () => {
    const browser = await createBrowser();
    try {
      logger.info({ url, profileId }, "sync scrape started");
      const profile = await scrapeProfile(url, browser);
      persistProfile(profile, profile.basicInfo.name ? "done" : "partial");
      exportToJson(profile.id);
      logger.info(
        {
          profileId: profile.id,
          placeName: profile.basicInfo.name,
          reviewCount: profile.reviews.length,
        },
        "sync scrape done",
      );
      return profile;
    } finally {
      await browser.close();
    }
  })();

  scrapeInflight.set(profileId, work);
  try {
    return await work;
  } finally {
    scrapeInflight.delete(profileId);
  }
}

function scrapeResponse(profile: GmbProfile, source: "scrape" | "cache") {
  return {
    source,
    profileId: profile.id,
    placeKey: placeKeyFromMapsUrl(profile.url),
    counts: {
      reviews: profile.reviews.length,
      photos: profile.photos.length,
      services: profile.services.length,
      products: profile.products.length,
      posts: profile.posts.length,
    },
    ...profile,
  };
}

/** Exit without Pino flushSync crash when logging failed just before exit. */
function exitAfterLog(code: number, useLogger = true): void {
  if (!useLogger) {
    setTimeout(() => process.exit(code), 50);
    return;
  }
  setTimeout(() => process.exit(code), 150);
}

function publicBaseUrl(req: express.Request, port: number): string {
  const host = req.get("host") ?? `127.0.0.1:${port}`;
  const xf = req.get("x-forwarded-proto");
  const first = xf?.split(",")[0]?.trim();
  const proto = first || req.protocol;
  return `${proto}://${host}`;
}

/**
 * Starts the REST API server.
 */
export async function startServer(): Promise<void> {
  ensureTables();
  const app = express();
  app.use(cors());
  app.use(express.json());

  /** Malformed JSON body (Postman typo, trailing comma, single quotes, etc.) */
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({
        error: "Invalid JSON body",
        detail: err.message,
        hint: 'Use Content-Type: application/json. Body: {"url":"..."} or {"urls":["..."]}',
        example: { url: "https://www.google.com/maps/place/..." },
      });
      return;
    }
    next(err);
  });

  const port = Number(process.env.API_PORT ?? 3000);

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      apiVersion: 3,
      scrape: {
        get: "GET /scrape?url=<encoded Google Maps place URL>",
        post: 'POST /scrape  body: {"url":"..."}',
        cached: "GET /scrape?url=...&cached=1  (skip browser, return DB only)",
      },
    });
  });

  /**
   * One-shot scrape: profile + reviews + photos + all sections in a single response.
   * Waits until Playwright finishes (may take 1–3+ minutes). Use Postman request timeout ≥ 5 min.
   */
  const handleScrape = async (req: express.Request, res: express.Response): Promise<void> => {
    const url = parseScrapeUrl(req);
    if (!url) {
      res.status(400).json({
        error: "Provide a Google Maps URL via query ?url=... or JSON body {\"url\":\"...\"}",
        examples: {
          get: `/scrape?url=${encodeURIComponent("https://www.google.com/maps/place/...")}`,
          post: { url: "https://www.google.com/maps/place/..." },
        },
      });
      return;
    }

    const profileId = profileIdFromMapsUrl(url);
    const db = getDb();

    if (wantsCachedOnly(req)) {
      const row = db.select().from(profiles).where(eq(profiles.id, profileId)).get();
      if (!row) {
        res.status(404).json({
          error: "not in database",
          profileId,
          hint: "Remove ?cached=1 or call /scrape without cached to run a live scrape",
        });
        return;
      }
      res.json(scrapeResponse(profileFromRow(row), "cache"));
      return;
    }

    try {
      const profile = await scrapeAndPersist(url);
      res.json(scrapeResponse(profile, "scrape"));
    } catch (e) {
      const detail = e instanceof Error ? e.message : String(e);
      logger.error({ url, profileId, detail }, "sync scrape failed");
      res.status(500).json({ error: "scrape failed", profileId, detail });
    }
  };

  app.get("/scrape", (req, res) => {
    void handleScrape(req, res);
  });
  app.post("/scrape", (req, res) => {
    void handleScrape(req, res);
  });

  app.post("/jobs", (req, res) => {
    const urls = parseJobUrls(req.body);
    if (!urls?.length) {
      res.status(400).json({
        error: "Provide a Google Maps URL via \"url\" (string) or \"urls\" (array)",
        example: {
          url: "https://www.google.com/maps/place/Innobuzz/...",
        },
        receivedKeys: req.body && typeof req.body === "object" ? Object.keys(req.body as object) : [],
      });
      return;
    }
    const id = `job-${Date.now()}`;
    const expectedProfileIds = urls.map((u) => profileIdFromMapsUrl(u));
    jobs.set(id, { id, urls, status: "queued", profileIds: [], placeNames: [] });
    void runJob(id, urls);
    res.json({
      id,
      status: "queued",
      urls,
      expectedProfileIds,
      hint: "Poll GET /jobs/:id until done. Then GET /profiles/{expectedProfileIds[0]} — not an old profile id.",
    });
  });

  app.get("/jobs", (_req, res) => {
    res.json([...jobs.values()]);
  });

  app.get("/jobs/:id", (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) {
      res.status(404).json({ error: "job not found" });
      return;
    }
    res.json(job);
  });

  /** Full parsed profiles by default. Use `?summary=1` for id/name/counts only (no rawJson string). */
  app.get("/profiles", (req, res) => {
    const db = getDb();
    const rows = db.select().from(profiles).all();
    const summary =
      req.query.summary === "1" || req.query.summary === "true" || req.query.summary === "yes";
    res.json(summary ? rows.map(profileListItem) : rows.map(profileFromRow));
  });

  /** Resolve profile id for a Maps URL before scraping (same id used when job completes). */
  app.get("/profiles/resolve", (req, res) => {
    const raw = typeof req.query.url === "string" ? req.query.url : "";
    if (!raw.trim()) {
      res.status(400).json({ error: "query param url required" });
      return;
    }
    res.json({
      url: raw.trim(),
      placeKey: placeKeyFromMapsUrl(raw),
      profileId: profileIdFromMapsUrl(raw),
      profileUrl: `/profiles/${profileIdFromMapsUrl(raw)}`,
      reviewsUrl: `/profiles/${profileIdFromMapsUrl(raw)}/reviews`,
    });
  });

  app.get("/profiles/:id", (req, res) => {
    const db = getDb();
    const row = db.select().from(profiles).where(eq(profiles.id, req.params.id)).get();
    if (!row) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(profileFromRow(row));
  });

  app.get("/profiles/:id/reviews", (req, res) => {
    const db = getDb();
    const row = db.select().from(profiles).where(eq(profiles.id, req.params.id)).get();
    if (!row) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(profileFromRow(row).reviews);
  });

  app.get("/profiles/:id/photos", (req, res) => {
    const db = getDb();
    const row = db.select().from(profiles).where(eq(profiles.id, req.params.id)).get();
    if (!row) {
      res.status(404).json({ error: "not found" });
      return;
    }
    res.json(profileFromRow(row).photos);
  });

  /**
   * Quick verification links: original Maps URL plus same-origin API URLs for profile JSON, reviews, and photos.
   */
  app.get("/profiles/:id/links", (req, res) => {
    const db = getDb();
    const id = req.params.id;
    const row = db.select().from(profiles).where(eq(profiles.id, id)).get();
    if (!row) {
      res.status(404).json({ error: "not found" });
      return;
    }
    const base = publicBaseUrl(req, port);
    const profile = profileFromRow(row);
    const reviewCount = profile.reviews.length;
    const photoCount = profile.photos.length;
    res.json({
      profileId: id,
      placeName: row.name,
      mapsUrl: row.url,
      scrapedAt: row.scrapedAt,
      status: row.status,
      counts: { reviews: reviewCount, photos: photoCount },
      self: `${base}/profiles/${encodeURIComponent(id)}/links`,
      api: {
        health: `${base}/health`,
        profileJson: `${base}/profiles/${encodeURIComponent(id)}`,
        reviews: `${base}/profiles/${encodeURIComponent(id)}/reviews`,
        photos: `${base}/profiles/${encodeURIComponent(id)}/photos`,
        exportJson: {
          method: "POST" as const,
          url: `${base}/export`,
          body: { format: "json", profileId: id },
        },
      },
      hint: "Open mapsUrl in a browser to see the live listing; GET api.profileJson to confirm stored scrape.",
    });
  });


  const server = app.listen(port, () => {
    logger.info({ port }, "API listening");
  });
  server.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${port} is already in use (another API instance is running).`,
      );
      console.error(`  Fix: npm run stop:api   then   npm run start:api`);
      console.error(`  Or:   npm run restart:api`);
      console.error(`  Or change API_PORT in .env (e.g. 3021) and update Postman.`);
      exitAfterLog(1, false);
      return;
    }
    logger.error({ err }, "HTTP server error");
    exitAfterLog(1);
  });
}

async function runJob(id: string, urls: string[]): Promise<void> {
  const job = jobs.get(id);
  if (!job) return;
  job.status = "running";
  job.profileIds = [];
  job.placeNames = [];
  try {
    for (const url of urls) {
      logger.info({ jobId: id, url }, "scrape job started for URL");
      const profile = await scrapeAndPersist(url);
      job.profileIds!.push(profile.id);
      job.placeNames!.push(profile.basicInfo.name || profile.id);
    }
    job.status = "done";
  } catch (e) {
    job.status = "failed";
    job.error = e instanceof Error ? e.message : String(e);
  }
}

if (require.main === module) {
  void startServer().catch((e) => {
    console.error(e);
    exitAfterLog(1, false);
  });
}
