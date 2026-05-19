/**
 * One-off: open Maps like the scraper, scroll place panel, print tab / review counts.
 * Run: npx tsx scripts/peekReviewsDom.ts [url]
 */
import { createBrowserContext, createPage } from "../src/browser/context";
import { createBrowser } from "../src/browser/launcher";
import { scrollMapsPlacePanelDown } from "../src/browser/helpers";

const url = process.argv[2] ?? "https://maps.app.goo.gl/JZmAvB7p8wib8GQPA";

async function main(): Promise<void> {
  const browser = await createBrowser();
  const context = await createBrowserContext(browser, { viewport: { width: 1920, height: 1080 } });
  const page = await createPage(context);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90_000 });
    await page.waitForLoadState("load").catch(() => undefined);
    await page.waitForLoadState("networkidle", { timeout: 45_000 }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 8_000));
    const accept = page.getByRole("button", { name: /Accept all|I agree|Accept/i });
    if (await accept.count()) await accept.first().click({ timeout: 3_000 }).catch(() => undefined);
    await page
      .waitForSelector("h1.DUwDvf, div[role='region'][aria-label^='Information for']", {
        timeout: 45_000,
      })
      .catch(() => undefined);
    await new Promise((r) => setTimeout(r, 2_000));

    await scrollMapsPlacePanelDown(page, 22);
    await new Promise((r) => setTimeout(r, 600));
    await scrollMapsPlacePanelDown(page, 16);

    const tab = page.getByRole("tab", { name: /Reviews/i }).first();
    if (await tab.count()) await tab.click({ timeout: 6_000 }).catch(() => undefined);
    await new Promise((r) => setTimeout(r, 2_500));

    const deepTab = await page.evaluate(function countTabsInShadow() {
      const labels = [];
      const stack = [document];
      while (stack.length > 0) {
        const root = stack.pop();
        if (!root || !root.querySelectorAll) continue;
        const tabs = root.querySelectorAll('[role="tab"]');
        for (let i = 0; i < tabs.length; i += 1) {
          const t = tabs[i];
          labels.push((t.getAttribute("aria-label") || (t.textContent || "")).trim().slice(0, 80));
        }
        const all = root.querySelectorAll("*");
        for (let j = 0; j < all.length; j += 1) {
          const n = all[j];
          if (n && n.shadowRoot) stack.push(n.shadowRoot);
        }
      }
      return labels;
    });

    const deepReviewCards = await page.evaluate(function countReviewCardsDeep() {
      let n = 0;
      const stack = [document];
      while (stack.length > 0) {
        const root = stack.pop();
        if (!root || !root.querySelectorAll) continue;
        n += root.querySelectorAll("div.jftiEf[data-review-id]").length;
        const all = root.querySelectorAll("*");
        for (let j = 0; j < all.length; j += 1) {
          const el = all[j];
          if (el && el.shadowRoot) stack.push(el.shadowRoot);
        }
      }
      return n;
    });
    console.log("deep_role_tab_labels", JSON.stringify(deepTab.slice(0, 24)));
    console.log("deep_jftiEf_review_cards", deepReviewCards);

    console.log("role_tab_total", await page.locator('[role="tab"]').count());
    console.log("reviews_tab", await page.getByRole("tab", { name: /Reviews/i }).count());
    console.log("jftiEf_data_review_id", await page.locator("div.jftiEf[data-review-id]").count());
  } finally {
    await page.close().catch(() => undefined);
    await context.close().catch(() => undefined);
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
