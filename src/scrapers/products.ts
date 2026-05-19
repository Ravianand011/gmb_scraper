import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import { SELECTORS } from "../config/selectors";
import type { Product } from "../types/gmb";

const log = createChildLogger("products");

/**
 * Scrapes product cards when present.
 */
export async function scrapeProducts(page: Page, _profileUrl: string): Promise<Product[]> {
  const list: Product[] = [];
  try {
    const header = page.getByText(/^Products$/i).first();
    if (!(await header.count())) return list;
    const cards = page.locator(SELECTORS.products.card);
    const n = await cards.count();
    for (let i = 0; i < Math.min(n, 80); i += 1) {
      const c = cards.nth(i);
      const name = (await c.locator("span, div").first().innerText().catch(() => ""))?.trim() ?? "";
      const img = await c.locator("img").first().getAttribute("src");
      const link = await c.locator("a").first().getAttribute("href");
      if (name) list.push({ name, imageUrl: img ?? undefined, productUrl: link ?? undefined });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "products scrape failed");
  }
  return list;
}
