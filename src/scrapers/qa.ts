import { createHash } from "node:crypto";
import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import type { QAItem } from "../types/gmb";

const log = createChildLogger("qa");

/**
 * Scrapes Q&A when the section is present.
 */
export async function scrapeQa(page: Page, profileUrl: string): Promise<QAItem[]> {
  const list: QAItem[] = [];
  try {
    const section = page.getByText(/Questions\s*&\s*answers|Questions and answers/i).first();
    if (!(await section.count())) return list;
    const seeAll = page.getByRole("button", { name: /See all/i }).first();
    if (await seeAll.count()) await seeAll.click({ timeout: 5000 }).catch(() => undefined);

    const blocks = page.locator("div").filter({ hasText: /\?$/ });
    const n = await blocks.count();
    for (let i = 0; i < Math.min(n, 50); i += 1) {
      const qtext = (await blocks.nth(i).innerText().catch(() => ""))?.split("\n")[0]?.trim();
      if (!qtext || qtext.length < 3) continue;
      const id = createHash("md5").update(`${profileUrl}-qa-${qtext}`).digest("hex");
      list.push({
        id,
        question: qtext,
        questionAuthor: "",
        questionDate: "",
        questionLikes: 0,
        answers: [],
      });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "qa scrape failed");
  }
  return list;
}
