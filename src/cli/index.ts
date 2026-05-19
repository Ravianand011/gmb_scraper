#!/usr/bin/env node
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Command } from "commander";
import { count } from "drizzle-orm";
import { createBrowser, scrapeProfile } from "../scrapers";
import { ensureTables, getDb } from "../db/client";
import { persistProfile } from "../db/persist";
import { profiles } from "../db/schema";
import { runScrapeJobs, type ProgressSnapshot } from "../queue/jobQueue";
import { exportToJson } from "../export/toJson";
import { exportToCsv } from "../export/toCsv";
import { downloadPhotosForProfile } from "../export/downloadPhotos";
import { logger } from "../utils/logger";
import { ProxyRotator } from "../utils/proxy";

/** Applies CLI env overrides before launching the browser. */
function applyCliEnv(opts: {
  headed?: boolean;
  headless?: string;
  concurrency?: string;
  proxy?: string;
}): void {
  if (opts.headed) process.env.HEADLESS = "false";
  if (opts.headless !== undefined) process.env.HEADLESS = String(opts.headless);
  if (opts.concurrency !== undefined) process.env.CONCURRENCY = String(opts.concurrency);
  if (opts.proxy !== undefined) process.env.PROXY_LIST = String(opts.proxy);
}

/**
 * Renders a simple progress line for batch scrapes.
 */
function renderProgress(p: ProgressSnapshot): string {
  const total = Math.max(p.total, 1);
  const filled = Math.round((p.done / total) * 8);
  const bar = "■".repeat(filled) + "□".repeat(8 - filled);
  return `[${bar}] ${p.done}/${p.total} profiles | ${p.running} running | ${p.failed} failed`;
}

async function main(): Promise<void> {
  ensureTables();
  const program = new Command();
  program.name("gmb-scraper").description("Google Maps business profile scraper");

  program
    .command("scrape")
    .argument("[url]", "Single Maps URL")
    .option("--file <path>", "File with one URL per line")
    .option("--concurrency <n>")
    .option("--headed", "show Chromium window (same as HEADLESS=false)")
    .option("--headless <bool>", "true | false (default: visible browser unless HEADLESS=true)")
    .option("--proxy <url>")
    .option("--no-json", "Skip writing JSON snapshot after each profile", false)
    .action(async (
      url: string | undefined,
      opts: {
        file?: string;
        concurrency?: string;
        headed?: boolean;
        headless?: string;
        proxy?: string;
        noJson?: boolean;
      },
    ) => {
      applyCliEnv(opts);
      const browser = await createBrowser();
      const rotator = new ProxyRotator();
      const pickProxy = (): string | undefined => opts.proxy ?? rotator.next();
      const writeJson = !opts.noJson;
      try {
        if (opts.file) {
          const text = fs.readFileSync(path.resolve(opts.file), "utf8");
          const urls = [...new Set(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean))];
          let lastProgress = Date.now();
          await runScrapeJobs(
            urls,
            async (u) => {
              const profile = await scrapeProfile(u, browser, pickProxy());
              persistProfile(profile, profile.basicInfo.name ? "done" : "partial");
              if (writeJson) {
                exportToJson(profile.id);
              }
            },
            {
              concurrency: opts.concurrency ? Number(opts.concurrency) : undefined,
              onProgress: (p) => {
                if (Date.now() - lastProgress < 500) return;
                lastProgress = Date.now();
                process.stdout.write(`\r${renderProgress(p)}   `);
              },
            },
          );
          process.stdout.write("\n");
        } else if (url) {
          const profile = await scrapeProfile(url, browser, pickProxy());
          persistProfile(profile, profile.basicInfo.name ? "done" : "partial");
          if (writeJson) {
            const files = exportToJson(profile.id);
            logger.info(
              { files, reviewCount: profile.reviews.length },
              "export json — reviews live in each file's `reviews` array; DB table `reviews`",
            );
          }
          logger.info(
            { id: profile.id, name: profile.basicInfo.name, reviewCount: profile.reviews.length },
            "scrape complete",
          );
        } else {
          throw new Error("Provide a URL or --file");
        }
      } finally {
        await browser.close();
      }
    });

  program
    .command("export")
    .requiredOption("--format <fmt>", "json or csv")
    .option("--profileId <id>", "Profile id for JSON export (omit for all)")
    .action(async (opts: { format: string; profileId?: string }) => {
      const fmt = String(opts.format).toLowerCase();
      if (fmt === "json") {
        const files = exportToJson(opts.profileId);
        logger.info({ files }, "exported json");
      } else if (fmt === "csv") {
        const files = await exportToCsv();
        logger.info({ files }, "exported csv");
      } else {
        throw new Error("--format must be json or csv");
      }
    });

  program
    .command("photos")
    .requiredOption("--profileId <id>")
    .action(async (opts: { profileId: string }) => {
      const n = await downloadPhotosForProfile(opts.profileId);
      logger.info({ downloaded: n }, "photos done");
    });

  program.command("status").action(() => {
    const db = getDb();
    const row = db.select({ n: count() }).from(profiles).get();
    const payload = { profiles: row?.n ?? 0 };
    logger.info(payload, "db status");
    console.log(JSON.stringify(payload, null, 2));
  });

  program.command("server").action(async () => {
    const { startServer } = await import("../api/server");
    await startServer();
  });

  await program.parseAsync(process.argv);
}

main().catch((e) => {
  logger.error(e);
  process.exit(1);
});
