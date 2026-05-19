import { createHash } from "node:crypto";
import type { Page } from "playwright";
import { SELECTORS } from "../config/selectors";
import { createChildLogger } from "../utils/logger";
import { clickLocatorAndWait, returnToOverviewTab, scrollToBottom, waitForSelector } from "../browser/helpers";

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
import type { Photo } from "../types/gmb";

const log = createChildLogger("photos");

/**
 * Attempts to upgrade a Google image URL toward higher resolution.
 */
export function toFullResPhotoUrl(url: string): string {
  let u = url;
  u = u.replace(/=w\d+-h\d+/gi, "=s0");
  u = u.replace(/=s\d+/gi, "=s0");
  return u;
}

/**
 * Scrapes photo URLs from the Photos tab when available.
 */
async function scrapeOverviewImages(page: Page, out: Photo[], seen: Set<string>): Promise<void> {
  const imgs = page.locator(SELECTORS.photos.gridImg);
  const n = await imgs.count();
  for (let i = 0; i < Math.min(n, 40); i += 1) {
    const src =
      (await imgs.nth(i).getAttribute("src")) ??
      (await imgs.nth(i).getAttribute("data-src")) ??
      "";
    if (!src || !src.includes("http")) continue;
    const full = toFullResPhotoUrl(src);
    if (seen.has(full)) continue;
    seen.add(full);
    const id = createHash("md5").update(full).digest("hex").slice(0, 16);
    out.push({ id, url: full, category: "overview" });
  }
}

export async function scrapePhotos(page: Page, _profileUrl: string): Promise<Photo[]> {
  const out: Photo[] = [];
  const seen = new Set<string>();
  try {
    await scrapeOverviewImages(page, out, seen);

    const photosTab = page.getByRole("tab", { name: /Photos/i }).first();
    if (await photosTab.count()) {
      await clickLocatorAndWait(page, photosTab);
      await delay(800);
    }
    await waitForSelector(page, SELECTORS.photos.gridImg, 12_000).catch(() => false);
    await scrollToBottom(page);

    const imgs = page.locator(SELECTORS.photos.gridImg);
    const n = await imgs.count();
    let category = "all";
    const activeTab = page.locator('button[role="tab"][aria-selected="true"]').first();
    if (await activeTab.count()) {
      category = (await activeTab.innerText().catch(() => "")).trim() || category;
    }

    for (let i = 0; i < Math.min(n, 200); i += 1) {
      const src =
        (await imgs.nth(i).getAttribute("src")) ??
        (await imgs.nth(i).getAttribute("data-src")) ??
        "";
      if (!src || !src.includes("http")) continue;
      const full = toFullResPhotoUrl(src);
      if (seen.has(full)) continue;
      seen.add(full);
      const id = createHash("md5").update(full).digest("hex").slice(0, 16);
      out.push({ id, url: full, category });
    }

    await returnToOverviewTab(page).catch(() => undefined);
  } catch (e) {
    log.warn({ err: String(e) }, "photos scrape failed");
  }
  return out;
}
