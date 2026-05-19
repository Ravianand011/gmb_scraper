import { createHash } from "node:crypto";
import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import { scrollToBottom } from "../browser/helpers";
import type { Post } from "../types/gmb";

const log = createChildLogger("posts");

/**
 * Scrapes Google Posts / updates when visible.
 */
export async function scrapePosts(page: Page, profileUrl: string): Promise<Post[]> {
  const list: Post[] = [];
  try {
    const tab = page.getByRole("tab", { name: /Updates|Posts/i }).first();
    if (await tab.count()) await tab.click({ timeout: 5000 }).catch(() => undefined);
    await scrollToBottom(page);
    const cards = page.locator('div[role="article"]');
    const n = await cards.count();
    for (let i = 0; i < Math.min(n, 40); i += 1) {
      const text = (await cards.nth(i).innerText().catch(() => ""))?.trim() ?? "";
      if (!text) continue;
      const id = createHash("md5").update(`${profileUrl}-post-${i}-${text.slice(0, 40)}`).digest("hex");
      list.push({
        id,
        type: "update",
        text,
        publishedAt: "",
      });
    }
  } catch (e) {
    log.warn({ err: String(e) }, "posts scrape failed");
  }
  return list;
}
