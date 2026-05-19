import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import { SELECTORS } from "../config/selectors";
import type { Service } from "../types/gmb";

const log = createChildLogger("services");

/**
 * Scrapes listed services when the section exists.
 */
export async function scrapeServices(page: Page, _profileUrl: string): Promise<Service[]> {
  const list: Service[] = [];
  try {
    const header = page.getByText(/^Services$/i).first();
    if (!(await header.count())) return list;
    const items = page.locator(SELECTORS.services.item);
    const n = await items.count();
    for (let i = 0; i < Math.min(n, 100); i += 1) {
      const t = await items.nth(i).innerText().catch(() => "");
      const name = t.split("\n")[0]?.trim();
      if (name) list.push({ name, description: t });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "services scrape failed");
  }
  return list;
}
