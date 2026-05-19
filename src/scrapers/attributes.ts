import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import type { Attribute } from "../types/gmb";

const log = createChildLogger("attributes");

/**
 * Scrapes attribute chips (accessibility, amenities, etc.).
 */
export async function scrapeAttributes(page: Page, _profileUrl: string): Promise<Attribute[]> {
  const list: Attribute[] = [];
  try {
    const buttons = page.locator('button[jsaction*="attribute"]');
    const n = await buttons.count();
    for (let i = 0; i < Math.min(n, 100); i += 1) {
      const label = (await buttons.nth(i).getAttribute("aria-label")) ?? (await buttons.nth(i).innerText());
      const name = label?.trim() ?? "";
      if (name) list.push({ category: "General", name, value: true });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "attributes scrape failed");
  }
  return list;
}
