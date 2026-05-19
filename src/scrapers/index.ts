import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Browser, Page } from "playwright";
import { createBrowserContext, createPage } from "../browser/context";
import {
  dismissDialogs,
  expandAllSections,
  returnToOverviewTab,
  waitForGoogleMapsResolvedUrl,
  waitForSelector,
} from "../browser/helpers";
import { SELECTORS } from "../config/selectors";
import { humanDelay } from "../utils/delay";
import { createChildLogger } from "../utils/logger";
import { normalizeMapsUrl, placeKeyFromMapsUrl, resolveScrapeTargetUrl } from "../utils/mapsUrl";
import { getOutputDir } from "../export/toJson";
import type { GmbProfile } from "../types/gmb";
import { profileIdFromUrl, scrapeBasicInfo } from "./basicInfo";
import { scrapeAttributes } from "./attributes";
import { scrapeCourses } from "./courses";
import { scrapeEvents } from "./events";
import { scrapeHours } from "./hours";
import { scrapePhotos } from "./photos";
import { scrapePosts } from "./posts";
import { scrapeProducts } from "./products";
import { scrapeQa } from "./qa";
import { scrapeReviewsFromPage } from "./reviews";
import { scrapeServices } from "./services";

const log = createChildLogger("orchestrator");

function mergeReviewPhotosIntoProfile(profile: GmbProfile): void {
  const seen = new Set(profile.photos.map((p) => p.url));
  for (const r of profile.reviews) {
    for (const url of r.photos) {
      if (!url || seen.has(url)) continue;
      seen.add(url);
      profile.photos.push({
        id: createHash("md5").update(url).digest("hex").slice(0, 16),
        url,
        category: "review",
      });
    }
  }
}

/**
 * Detects common Google anti-bot interstitials.
 */
export async function detectCaptchaOrBlock(page: Page): Promise<boolean> {
  const html = await page.content().catch(() => "");
  return (
    /unusual traffic/i.test(html) ||
    /recaptcha/i.test(html) ||
    /g-recaptcha/i.test(html) ||
    /sorry\/index/i.test(page.url())
  );
}

/**
 * Writes raw HTML for a failed navigation to disk for debugging.
 */
export async function saveFailedHtml(profileKey: string, page: Page): Promise<void> {
  const dir = path.join(getOutputDir(), "failed");
  fs.mkdirSync(dir, { recursive: true });
  const html = await page.content().catch(() => "");
  fs.writeFileSync(path.join(dir, `${profileKey}.html`), html, "utf8");
}

/**
 * Scrapes a single Maps place into a structured profile object.
 *
 * Flow (same browser tab): navigate → {@link scrapeBasicInfo} → **{@link scrapeReviewsFromPage}**
 * (uses `basicInfo.totalReviews` as a scroll hint) → remaining sections.
 *
 * @param url - Maps place or search URL
 * @param browser - Shared browser instance
 * @param proxyUrl - Optional per-job proxy
 */
export async function scrapeProfile(url: string, browser: Browser, proxyUrl?: string): Promise<GmbProfile> {
  const canonical = normalizeMapsUrl(url);
  const browseUrl = resolveScrapeTargetUrl(canonical);
  if (browseUrl !== canonical) {
    log.info({ from: "search", to: browseUrl }, "resolved kgmid to Maps URL");
  }
  const id = profileIdFromUrl(canonical);
  const placeKey = placeKeyFromMapsUrl(canonical);
  log.info({ id, placeKey, url: canonical.slice(0, 120) }, "scrape profile id");
  const scrapedAt = new Date().toISOString();

  const profile: GmbProfile = {
    id,
    url: canonical,
    scrapedAt,
    basicInfo: {
      name: "",
      category: [],
      address: "",
      city: "",
      state: "",
      zip: "",
      country: "",
      phone: "",
      website: "",
      plusCode: "",
      coordinates: { lat: 0, lng: 0 },
      rating: 0,
      totalReviews: 0,
      priceLevel: "",
      description: "",
      openNow: false,
      claimedStatus: false,
    },
    hours: { regularHours: [], holidayHours: [], moreHoursTypes: [] },
    photos: [],
    reviews: [],
    services: [],
    products: [],
    events: [],
    posts: [],
    qa: [],
    attributes: [],
    courses: [],
  };

  const context = await createBrowserContext(browser, { proxyUrl });
  const page = await createPage(context);

  try {
    await page.goto(browseUrl, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await waitForGoogleMapsResolvedUrl(page, 60_000);
    await page.waitForLoadState("load").catch(() => undefined);
    await page.waitForLoadState("networkidle", { timeout: 35_000 }).catch(() => undefined);
    await humanDelay();
    if (await detectCaptchaOrBlock(page)) {
      log.warn({ url: canonical }, "CAPTCHA or block detected");
      await saveFailedHtml(id, page);
      return profile;
    }

    await dismissDialogs(page);
    await waitForSelector(page, SELECTORS.mainPane, 25_000);
    await page
      .waitForSelector("h1.DUwDvf, div[role='region'][aria-label^='Information for']", {
        timeout: 35_000,
        state: "visible",
      })
      .catch(() => undefined);

    const placeUrl = page.url();
    try {
      profile.basicInfo = await scrapeBasicInfo(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "basicInfo failed");
    }

    await expandAllSections(page);

    try {
      profile.hours = await scrapeHours(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "hours failed");
    }
    try {
      profile.photos = await scrapePhotos(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "photos failed");
    }

    await returnToOverviewTab(page);

    // Reviews: opens Reviews tab/panel, scrolls feed (needs visible browser when HEADLESS=true)
    try {
      profile.reviews = await scrapeReviewsFromPage(page, placeUrl, profile.basicInfo.totalReviews);
      log.info({ id, reviewCount: profile.reviews.length }, "reviews scraped");
    } catch (e) {
      log.warn({ err: String(e) }, "reviews failed");
    }

    mergeReviewPhotosIntoProfile(profile);
    await returnToOverviewTab(page);
    await expandAllSections(page);

    try {
      profile.services = await scrapeServices(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "services failed");
    }
    try {
      profile.products = await scrapeProducts(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "products failed");
    }
    try {
      profile.events = await scrapeEvents(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "events failed");
    }
    try {
      profile.posts = await scrapePosts(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "posts failed");
    }
    try {
      profile.qa = await scrapeQa(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "qa failed");
    }
    try {
      profile.attributes = await scrapeAttributes(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "attributes failed");
    }
    try {
      profile.courses = await scrapeCourses(page, placeUrl);
    } catch (e) {
      log.warn({ err: String(e) }, "courses failed");
    }

    if (profile.photos.length === 0) {
      try {
        const more = await scrapePhotos(page, placeUrl);
        for (const p of more) {
          if (!profile.photos.some((x) => x.id === p.id)) profile.photos.push(p);
        }
      } catch {
        /* optional */
      }
    }

    log.info(
      {
        id,
        reviews: profile.reviews.length,
        photos: profile.photos.length,
        services: profile.services.length,
        posts: profile.posts.length,
        qa: profile.qa.length,
      },
      "scrape sections complete",
    );
  } catch (e) {
    log.error({ err: String(e), url: canonical }, "scrapeProfile failed");
    await saveFailedHtml(id, page).catch(() => undefined);
  } finally {
    await page.close().catch(() => undefined);
    await context.close().catch(() => undefined);
  }

  return profile;
}

export { createBrowser } from "../browser/launcher";
export { normalizeMapsUrl, resolveScrapeTargetUrl } from "../utils/mapsUrl";
/** Reviews panel scraper (expects an open Maps place `page` from {@link scrapeProfile}). */
export { scrapeReviewsFromPage } from "./reviews";
