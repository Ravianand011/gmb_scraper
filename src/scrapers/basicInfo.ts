import type { Page } from "playwright";
import { SELECTORS } from "../config/selectors";
import { createChildLogger } from "../utils/logger";
import { extractText, waitForSelector } from "../browser/helpers";
import { profileIdFromMapsUrl } from "../utils/mapsUrl";
import type { BasicInfo } from "../types/gmb";

const log = createChildLogger("basicInfo");

/**
 * Parses "?q=lat,lng" or "@lat,lng" style coordinates from a Maps URL.
 */
export function coordsFromUrl(profileUrl: string): { lat: number; lng: number } {
  try {
    const u = new URL(profileUrl);
    const q = u.searchParams.get("q");
    if (q) {
      const m = q.match(/(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/);
      if (m) return { lat: parseFloat(m[1]!), lng: parseFloat(m[2]!) };
    }
    const at = profileUrl.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/);
    if (at) return { lat: parseFloat(at[1]!), lng: parseFloat(at[2]!) };
  } catch {
    /* ignore */
  }
  return { lat: 0, lng: 0 };
}

/**
 * Scrapes core business fields from the loaded Maps place panel.
 * @param page - Playwright page on a place URL
 * @param profileUrl - Canonical place URL
 */
export async function scrapeBasicInfo(page: Page, profileUrl: string): Promise<BasicInfo> {
  const empty: BasicInfo = {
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
    coordinates: coordsFromUrl(profileUrl),
    rating: 0,
    totalReviews: 0,
    priceLevel: "",
    description: "",
    openNow: false,
    claimedStatus: false,
  };

  try {
    await waitForSelector(page, SELECTORS.mainPane, 15_000);
    await waitForSelector(page, "h1.DUwDvf", 12_000).catch(() => false);

    let name =
      (await page.locator("h1.DUwDvf").first().innerText({ timeout: 8_000 }).catch(() => ""))?.trim() ?? "";
    if (!name) {
      name = (await extractText(page, SELECTORS.basicInfo.title)) ?? "";
    }
    if (!name) {
      const infoAria = await page
        .locator(SELECTORS.basicInfo.infoRegion)
        .first()
        .getAttribute("aria-label", { timeout: 5_000 })
        .catch(() => null);
      const m = infoAria?.match(/^Information for\s+(.+)/i);
      if (m) name = m[1]!.trim();
    }

    let address =
      (await page
        .locator('button[data-item-id="address"] .Io6YTe')
        .first()
        .innerText({ timeout: 6_000 })
        .catch(() => ""))?.trim() ?? "";
    if (!address) {
      address = (await extractText(page, SELECTORS.basicInfo.address)) ?? "";
    }

    let phone =
      (await page
        .locator('button[data-item-id^="phone:"] .Io6YTe, button[data-item-id*="phone"] .Io6YTe')
        .first()
        .innerText({ timeout: 6_000 })
        .catch(() => ""))?.trim() ?? "";
    if (!phone) {
      phone =
        (await extractText(page, SELECTORS.basicInfo.phone)) ??
        (await page.locator('a[href^="tel:"]').first().innerText({ timeout: 4_000 }).catch(() => null))?.trim() ??
        "";
    }

    const plusCode =
      (await page
        .locator('button[data-item-id="oloc"] .Io6YTe')
        .first()
        .innerText({ timeout: 4_000 })
        .catch(() => ""))?.trim() ??
      (await extractText(page, SELECTORS.basicInfo.plusCode)) ??
      "";
    // Website link is optional; default locator wait would block ~30s and discard name/address on timeout.
    const website =
      (await page
        .locator(
          `${SELECTORS.basicInfo.website}, a[data-item-id="authority"], a[data-item-id*="website" i]`,
        )
        .first()
        .getAttribute("href", { timeout: 5_000 })
        .catch(() => null)) ?? "";

    let rating = 0;
    const largeText =
      (await page
        .locator(SELECTORS.basicInfo.ratingDisplayLarge)
        .first()
        .innerText({ timeout: 4_000 })
        .catch(() => ""))?.trim() ?? "";
    const largeM = largeText.match(/^(\d+(?:\.\d+)?)/);
    if (largeM) rating = parseFloat(largeM[1]!);

    if (!rating) {
      const starSummary = await page
        .locator(SELECTORS.basicInfo.ratingStarsSummary)
        .first()
        .getAttribute("aria-label", { timeout: 4_000 })
        .catch(() => null);
      if (starSummary) {
        const m = starSummary.match(/(\d+(?:\.\d+)?)\s*star/i);
        if (m) rating = parseFloat(m[1]!);
      }
    }

    let ratingText = "";
    if (!rating) {
      ratingText = await page
        .locator('div.F7nice span[aria-hidden="true"]')
        .first()
        .innerText({ timeout: 4_000 })
        .catch(() => "");
      if (!ratingText) {
        ratingText = await page
          .locator("div.F7nice span")
          .first()
          .innerText({ timeout: 3_000 })
          .catch(() => "");
      }
      if (ratingText) {
        const m = ratingText.match(/(\d+(\.\d+)?)/);
        if (m) rating = parseFloat(m[1]!);
      }
    }

    // Avoid `[aria-label*="star" i].first()`: histogram rows look like "5 stars, 29 reviews" and would steal "5".
    if (!rating) {
      const chartAria = await page
        .locator("div.jANrlb [aria-label*='star' i], div.PPCwl [aria-label*='star' i]")
        .first()
        .getAttribute("aria-label", { timeout: 3_000 })
        .catch(() => null);
      if (chartAria && !/,\s*\d[\d,]*\s*reviews?/i.test(chartAria)) {
        const m = chartAria.match(/(\d+(?:\.\d+)?)\s*star/i);
        if (m) rating = parseFloat(m[1]!);
      }
    }

    let totalReviews = 0;
    const rc = page.locator(SELECTORS.basicInfo.reviewCountButton).first();
    if (await rc.count()) {
      const t = await rc.innerText({ timeout: 5_000 }).catch(() => "");
      const m = t.replace(/,/g, "").match(/(\d+)/);
      if (m) totalReviews = parseInt(m[1]!, 10);
    }
    if (!totalReviews) {
      const hist = page.locator(SELECTORS.basicInfo.reviewHistogramRow);
      const hn = await hist.count();
      let histSum = 0;
      for (let i = 0; i < hn; i += 1) {
        const label = await hist.nth(i).getAttribute("aria-label").catch(() => null);
        const rowM = label?.match(/,\s*([\d,]+)\s*reviews?/i);
        if (rowM) histSum += parseInt(rowM[1]!.replace(/,/g, ""), 10);
      }
      if (histSum > 0) totalReviews = histSum;
    }
    if (!totalReviews) {
      const reviewAria = await page
        .locator(SELECTORS.basicInfo.reviewCountAria)
        .first()
        .getAttribute("aria-label", { timeout: 4_000 })
        .catch(() => null);
      if (reviewAria) {
        const m = reviewAria.match(/([\d,]+)\s*review/i);
        if (m) totalReviews = parseInt(m[1]!.replace(/,/g, ""), 10);
      }
    }
    if (!totalReviews) {
      const reviewAriaLoose = await page
        .locator('[aria-label$="reviews"], [aria-label$="review"]')
        .first()
        .getAttribute("aria-label", { timeout: 3_000 })
        .catch(() => null);
      if (reviewAriaLoose) {
        const m = reviewAriaLoose.match(/([\d,]+)\s*review/i);
        if (m) totalReviews = parseInt(m[1]!.replace(/,/g, ""), 10);
      }
    }
    if (!totalReviews) {
      const chartBtn = page.getByRole("button", { name: /\d[\d,]*\s+reviews?/i }).first();
      if (await chartBtn.count()) {
        const t = await chartBtn.innerText({ timeout: 4_000 }).catch(() => "");
        const m = t.replace(/,/g, "").match(/(\d+)/);
        if (m) totalReviews = parseInt(m[1]!, 10);
      }
    }
    if (!totalReviews) {
      const chartText = await page
        .locator("div.jANrlb, div.PPCwl, div.F7nice")
        .first()
        .innerText({ timeout: 4_000 })
        .catch(() => "");
      const m = chartText.replace(/,/g, "").match(/([\d]+)\s*reviews?/i);
      if (m) totalReviews = parseInt(m[1]!, 10);
    }

    const description = (await extractText(page, SELECTORS.basicInfo.description)) ?? "";
    const hoursText = (await extractText(page, SELECTORS.basicInfo.hoursStatus)) ?? "";
    const openNow = /open/i.test(hoursText) && !/closed/i.test(hoursText);

    const categories: string[] = [];
    const catLoc = page.locator(SELECTORS.basicInfo.category);
    const n = await catLoc.count();
    for (let i = 0; i < Math.min(n, 6); i += 1) {
      const tx = await catLoc.nth(i).innerText({ timeout: 3_000 }).catch(() => "");
      if (tx.trim()) categories.push(tx.trim());
    }

    const parts = address.split(",").map((s) => s.trim());
    const city = parts.length > 1 ? parts[parts.length - 3] ?? "" : "";
    const stateZip = parts.length > 1 ? parts[parts.length - 2] ?? "" : "";
    const country = parts.length > 0 ? parts[parts.length - 1] ?? "" : "";
    let state = "";
    let zip = "";
    const sz = stateZip.match(/^([A-Za-z]{2,})\s+([\d-]+)$/);
    if (sz) {
      state = sz[1] ?? "";
      zip = sz[2] ?? "";
    } else {
      state = stateZip;
    }

    const priceEl = page.locator(SELECTORS.basicInfo.priceLevel).filter({ hasText: /\$/ });
    const priceLevel = (await priceEl.first().innerText({ timeout: 3_000 }).catch(() => "")) ?? "";

    const coordsState = await page
      .evaluate(() => {
        const w = window as unknown as { APP_INITIALIZATION_STATE?: unknown };
        return w.APP_INITIALIZATION_STATE;
      })
      .catch(() => null);

    let coords = coordsFromUrl(profileUrl);
    if (coordsState !== null && coordsState !== undefined) {
      try {
        const s = JSON.stringify(coordsState);
        const m = s.match(/(-?\d{1,3}\.\d+),(-?\d{1,3}\.\d+)/);
        if (m) {
          const cand = { lat: parseFloat(m[1]!), lng: parseFloat(m[2]!) };
          if (Math.abs(cand.lat) <= 90 && Math.abs(cand.lng) <= 180) coords = cand;
        }
      } catch {
        /* ignore */
      }
    }

    return {
      ...empty,
      name,
      category: categories.length ? categories : empty.category,
      address,
      city,
      state,
      zip,
      country,
      phone,
      website,
      plusCode: plusCode.trim(),
      coordinates: coords,
      rating,
      totalReviews,
      priceLevel: priceLevel.trim(),
      description,
      openNow,
      claimedStatus: (await page.locator(SELECTORS.basicInfo.claimed).count()) > 0,
    };
  } catch (e) {
    log.warn({ err: String(e) }, "basicInfo scrape failed");
    return empty;
  }
}

/** @see profileIdFromMapsUrl */
export function profileIdFromUrl(url: string): string {
  return profileIdFromMapsUrl(url);
}
