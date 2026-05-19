import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import type { GmbEvent } from "../types/gmb";

const log = createChildLogger("events");

/**
 * Scrapes event cards when an Events section exists.
 */
export async function scrapeEvents(page: Page, _profileUrl: string): Promise<GmbEvent[]> {
  const list: GmbEvent[] = [];
  try {
    const header = page.getByText(/^Events$/i).first();
    if (!(await header.count())) return list;
    const cards = page.locator('div[role="article"]');
    const n = await cards.count();
    for (let i = 0; i < Math.min(n, 30); i += 1) {
      const t = await cards.nth(i).innerText().catch(() => "");
      if (t.trim().length > 3) {
        list.push({
          title: t.split("\n")[0]?.trim() ?? "Event",
          startDate: "",
          description: t,
        });
      }
    }
  } catch (e) {
    log.warn({ err: String(e) }, "events scrape failed");
  }
  return list;
}
