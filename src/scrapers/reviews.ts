import type { Page } from "playwright";
import { dismissDialogs, scrollMapsPlacePanelDown, waitForSelector, clickAndWait } from "../browser/helpers";
import { SELECTORS } from "../config/selectors";
import { createChildLogger } from "../utils/logger";
import type { Review } from "../types/gmb";

const log = createChildLogger("reviews");

type ExtractedReviewRow = {
  reviewId: string | null;
  author: string | null;
  authorProfileUrl: string | null;
  rating: number | null;
  date: string | null;
  text: string | null;
  ownerReplyText: string | null;
  photos: string[];
};

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toGmbReview(row: ExtractedReviewRow): Review {
  let id = row.reviewId?.trim() ?? "";
  if (!id) {
    let h = 0;
    const basis = `${row.author ?? ""}\0${row.date ?? ""}\0${(row.text ?? "").slice(0, 160)}`;
    for (let i = 0; i < basis.length; i++) h = (h * 31 + basis.charCodeAt(i)) | 0;
    id = `synth-${(h >>> 0).toString(16)}`;
  }
  const r = row.rating ?? 0;
  const rel = row.date ?? "";
  const owner = row.ownerReplyText?.trim();
  return {
    id,
    authorName: row.author ?? "",
    authorUrl: row.authorProfileUrl ?? "",
    rating: Number.isFinite(r) ? r : 0,
    text: row.text ?? "",
    date: rel,
    relativeDate: rel,
    ownerReply: owner ? { text: owner, date: "" } : undefined,
    photos: row.photos ?? [],
  };
}

async function reviewCountHintFromPage(page: Page): Promise<number> {
  for (const sel of [
    SELECTORS.basicInfo.reviewCountButton,
    SELECTORS.basicInfo.reviewCountAria,
    'button[jsaction*="reviewChart"]',
  ]) {
    const el = page.locator(sel).first();
    const label =
      (await el.getAttribute("aria-label").catch(() => null)) ??
      (await el.innerText({ timeout: 2_000 }).catch(() => ""));
    const m = label.replace(/,/g, "").match(/([\d]+)\s*reviews?/i);
    if (m) return parseInt(m[1]!, 10);
  }
  const chartBtn = page.getByRole("button", { name: /\d[\d,]*\s+reviews?/i }).first();
  if (await chartBtn.isVisible({ timeout: 1_500 }).catch(() => false)) {
    const t = await chartBtn.innerText({ timeout: 2_000 }).catch(() => "");
    const m = t.replace(/,/g, "").match(/(\d+)/);
    if (m) return parseInt(m[1]!, 10);
  }
  return 0;
}

/** Opens the reviews list via chart button, tab strip, or "N reviews" control. */
async function openReviewsView(page: Page): Promise<boolean> {
  const S = SELECTORS.reviews;

  for (const selector of [
    SELECTORS.basicInfo.reviewCountButton,
    S.openReviewsPanel,
    S.openReviewsPanelLoose,
  ]) {
    try {
      const loc = page.locator(selector).first();
      if (await loc.isVisible({ timeout: 2_500 })) {
        await loc.click({ force: true, timeout: 5_000 });
        await delay(1_200);
        if ((await page.locator(S.reviewCard).count()) > 0) return true;
      }
    } catch {
      /* next */
    }
  }

  try {
    const chartBtn = page.getByRole("button", { name: /\d[\d,]*\s+reviews?/i }).first();
    if (await chartBtn.isVisible({ timeout: 2_000 })) {
      await chartBtn.click({ force: true, timeout: 5_000 });
      await delay(1_200);
      if ((await page.locator(S.reviewCard).count()) > 0) return true;
    }
  } catch {
    /* ignore */
  }

  for (const selector of [
    S.reviewsTabByClass,
    S.reviewsTabByJsaction,
    S.reviewsTabWithIndex,
    S.reviewsTabByHasReviewsLabel,
    S.reviewsTab,
  ]) {
    try {
      const loc = page.locator(selector).first();
      if (await loc.isVisible({ timeout: 3_500 })) {
        await loc.click();
        await delay(500);
        return true;
      }
    } catch {
      /* next */
    }
  }

  try {
    const tabs = page.locator(S.tabButton);
    const count = await tabs.count();
    for (let i = 0; i < count; i++) {
      if (/reviews/i.test((await tabs.nth(i).textContent()) ?? "")) {
        await tabs.nth(i).click();
        await delay(500);
        return true;
      }
    }
  } catch {
    /* ignore */
  }

  try {
    const chip = page.locator(S.openReviewsPanel).first();
    if (await chip.isVisible({ timeout: 2_500 })) {
      await chip.click();
      await delay(500);
      return true;
    }
  } catch {
    /* ignore */
  }

  log.warn("Reviews view not opened");
  return false;
}

async function findScrollContainer(page: Page): Promise<import("playwright").Locator | null> {
  for (const sel of [
    'div[role="feed"]',
    "div.m6QErb.DxyBCb.kA9KIf.dS8AEf",
    "div.m6QErb.WNBkOb",
    "div.m6QErb",
    'div[aria-label*="Reviews" i]',
    "div.section-layout.section-scrollbox",
  ]) {
    const el = page.locator(sel).first();
    if (!(await el.isVisible({ timeout: 800 }).catch(() => false))) continue;
    if (await el.evaluate((n) => n.scrollHeight > n.clientHeight + 10).catch(() => false)) {
      return el;
    }
  }
  return null;
}

async function scrollReviewsToBottom(
  page: Page,
  opts: {
    maxScrolls?: number;
    scrollPause?: number;
    noNewReviewsLimit?: number;
    targetCount?: number;
  } = {},
): Promise<void> {
  const {
    maxScrolls = 450,
    scrollPause = 480,
    noNewReviewsLimit = 16,
    targetCount,
  } = opts;

  const container = await findScrollContainer(page);
  let lastCount = 0;
  let stableRounds = 0;

  for (let i = 0; i < maxScrolls; i++) {
    const currentCount: number = await page.evaluate((sel) => {
      const seen = new Set<string>();
      let n = 0;
      for (const el of document.querySelectorAll(sel)) {
        const rid = el.getAttribute("data-review-id") ?? "";
        if (rid) {
          if (seen.has(rid)) continue;
          seen.add(rid);
        }
        n++;
      }
      return n;
    }, SELECTORS.reviews.reviewCard);

    if (targetCount && currentCount >= targetCount) {
      log.info({ currentCount, targetCount }, "Target reached");
      break;
    }

    if (currentCount > lastCount) {
      lastCount = currentCount;
      stableRounds = 0;
      log.info({ currentCount, scroll: i + 1 }, "Reviews loaded");
    } else {
      stableRounds++;
      if (stableRounds >= noNewReviewsLimit) {
        log.info({ stableRounds }, "Scroll complete");
        break;
      }
    }

    if (container) {
      await container.evaluate((el) =>
        el.scrollBy({ top: Math.max(220, el.clientHeight * 0.52), behavior: "smooth" }),
      );
    } else {
      await page.evaluate(() => window.scrollBy({ top: 720, behavior: "smooth" }));
    }

    try {
      const btn = page.locator(SELECTORS.reviews.moreReviewsButton).first();
      if (await btn.isVisible({ timeout: 600 })) {
        await btn.click({ timeout: 1_200 });
        await delay(350);
      }
    } catch {
      /* not present */
    }

    await delay(scrollPause);
  }
}

async function expandAllReviews(page: Page): Promise<void> {
  const more = page.locator(`${SELECTORS.reviews.reviewCard} ${SELECTORS.reviews.moreButton}`);
  const n = await more.count();
  let expanded = 0;
  for (let i = 0; i < Math.min(n, 300); i += 4) {
    const batch = Array.from({ length: Math.min(4, n - i) }, (_, k) =>
      more.nth(i + k).click({ timeout: 800 }).catch(() => null),
    );
    const results = await Promise.all(batch);
    expanded += results.filter(Boolean).length;
    await delay(140);
  }
  if (expanded) log.info({ expanded }, "Expanded truncated reviews");
}

async function extractReviewRows(page: Page): Promise<ExtractedReviewRow[]> {
  return page.evaluate((sel) => {
    const all = Array.from(document.querySelectorAll(sel)) as HTMLElement[];

    const matchSet = new Set(all);
    const roots = all.filter((el) => {
      let p = el.parentElement;
      while (p) {
        if (matchSet.has(p)) return false;
        p = p.parentElement;
      }
      return true;
    });

    const seen = new Set<string>();
    const unique = roots.filter((el) => {
      const rid = el.getAttribute("data-review-id") ?? "";
      if (!rid) return true;
      if (seen.has(rid)) return false;
      seen.add(rid);
      return true;
    });

    type Row = {
      reviewId: string | null;
      author: string | null;
      authorProfileUrl: string | null;
      rating: number | null;
      date: string | null;
      text: string | null;
      ownerReplyText: string | null;
      photos: string[];
    };

    return unique.map((el): Row => {
      const reviewId = el.getAttribute("data-review-id")?.trim() ?? null;

      const authorEl =
        el.querySelector(".d4r55") ||
        el.querySelector(".WNxzHc .d4r55") ||
        el.querySelector(".WNxzHc");
      const author = authorEl?.textContent?.trim() || null;

      const link = el.querySelector<HTMLElement>(
        'button[data-href*="contrib"], a[href*="contrib"], button[jsaction*="reviewerLink"][data-href*="contrib"]',
      );
      const authorProfileUrl =
        link?.getAttribute("data-href")?.trim() || link?.getAttribute("href")?.trim() || null;

      const stars = el.querySelector<HTMLElement>(
        'span.kvMYJc[role="img"], span[role="img"][aria-label*="star" i]',
      );
      const m = stars?.getAttribute("aria-label")?.match(/(\d+(?:\.\d+)?)/);
      const rating = m ? parseFloat(m[1]) : null;

      const date = el.querySelector("span.rsqaWe")?.textContent?.trim() || null;
      const text = el.querySelector("span.wiI7pd, .MyEned")?.textContent?.trim() || null;
      const ownerReplyText = el.querySelector("div.CDe7pd")?.textContent?.trim() || null;

      const photos: string[] = [];
      el.querySelectorAll<HTMLImageElement>("img[src]").forEach((img) => {
        const s = img.src;
        if (!s || !/googleusercontent|ggpht/i.test(s)) return;
        if (/[?&=]w([1-9]|[1-5][0-9]|6[0-4])($|[^0-9])/i.test(s)) return;
        if (!photos.includes(s)) photos.push(s);
      });

      return { reviewId, author, authorProfileUrl, rating, date, text, ownerReplyText, photos };
    });
  }, SELECTORS.reviews.reviewCard);
}

/**
 * Scrapes reviews from an already-open Maps place page.
 * Called from {@link scrapeProfile} after {@link scrapeBasicInfo} on the same tab.
 */
export async function scrapeReviewsFromPage(
  page: Page,
  placeUrl: string,
  totalReviewsHint = 0,
): Promise<Review[]> {
  const out: Review[] = [];
  try {
    await waitForSelector(page, SELECTORS.mainPane, 20_000);
    await dismissDialogs(page);
    await scrollMapsPlacePanelDown(page, 12);
    const openedTab = await openReviewsView(page);
    if (!openedTab) {
      log.warn({ placeUrl }, "Reviews view not opened — retrying panel openers");
      await clickAndWait(page, SELECTORS.reviews.openReviewsPanel);
      await delay(600);
      if ((await page.locator(SELECTORS.reviews.reviewCard).count()) === 0) {
        await clickAndWait(page, SELECTORS.reviews.openReviewsPanelLoose);
        await delay(600);
      }
    }
    await page
      .waitForSelector(SELECTORS.reviews.reviewCard, { timeout: 45_000 })
      .catch(() => undefined);

    const cardCount = await page.locator(SELECTORS.reviews.reviewCard).count();
    if (cardCount === 0) {
      log.warn({ placeUrl }, "No review cards in DOM — retry openReviewsView");
      await openReviewsView(page);
      await delay(1_500);
    }

    let reviewHint = totalReviewsHint;
    if (reviewHint <= 0) reviewHint = await reviewCountHintFromPage(page);

    const maxScrolls =
      reviewHint > 0
        ? Math.min(400, Math.max(60, Math.ceil(reviewHint / 5) + 30))
        : 300;

    await scrollReviewsToBottom(page, {
      maxScrolls,
      scrollPause: 480,
      noNewReviewsLimit: 16,
      targetCount: reviewHint > 0 ? reviewHint : undefined,
    });

    await delay(900);

    const moreBtn = page.locator(SELECTORS.reviews.moreReviewsButton).first();
    if (await moreBtn.isVisible().catch(() => false)) {
      await moreBtn.click({ timeout: 2_500 }).catch(() => undefined);
      await delay(450);
    }

    await expandAllReviews(page);
    await delay(650);
    const rows = await extractReviewRows(page);
    const seenIds = new Map<string, number>();
    for (const row of rows) {
      const review = toGmbReview(row);
      const n = seenIds.get(review.id) ?? 0;
      seenIds.set(review.id, n + 1);
      if (n > 0) review.id = `${review.id}-dup${n}`;
      out.push(review);
    }
    return out;
  } catch (e) {
    log.warn({ err: String(e), placeUrl }, "scrapeReviewsFromPage failed");
    return out;
  }
}
