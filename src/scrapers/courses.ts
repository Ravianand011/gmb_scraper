import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import type { Course } from "../types/gmb";

const log = createChildLogger("courses");

/**
 * Scrapes course cards for education-style listings.
 */
export async function scrapeCourses(page: Page, _profileUrl: string): Promise<Course[]> {
  const list: Course[] = [];
  try {
    const header = page.getByText(/^Courses$/i).first();
    if (!(await header.count())) return list;
    const cards = page.locator('div[role="article"]');
    const n = await cards.count();
    for (let i = 0; i < Math.min(n, 40); i += 1) {
      const t = await cards.nth(i).innerText().catch(() => "");
      const name = t.split("\n")[0]?.trim();
      if (name) list.push({ name, description: t });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "courses scrape failed");
  }
  return list;
}
