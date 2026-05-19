import type { Locator, Page } from "playwright";
import { SELECTORS } from "../config/selectors";
import { actionJitter, humanDelay, sleep } from "../utils/delay";

/**
 * After `goto(maps.app.goo.gl/…)` or similar, redirects may finish after `domcontentloaded`.
 * Wait until the address bar shows a Google Maps path so the place panel + tabs exist.
 */
export async function waitForGoogleMapsResolvedUrl(page: Page, timeoutMs = 60_000): Promise<void> {
  await page
    .waitForURL(
      (u) =>
        /\/maps\//.test(`${u.pathname}${u.search}`) &&
        (/google\./i.test(u.hostname) || /maps\./i.test(u.hostname)),
      { timeout: timeoutMs },
    )
    .catch(() => undefined);
}

/**
 * Waits a human-like random delay (from env DELAY_MIN / DELAY_MAX).
 */
export async function humanDelayWrapper(): Promise<void> {
  await humanDelay();
}

/**
 * Scrolls the page to the bottom in irregular chunks to trigger lazy loading.
 * @param page - Playwright page
 */
export async function scrollToBottom(page: Page): Promise<void> {
  let last = 0;
  for (let i = 0; i < 25; i += 1) {
    const delta = 200 + Math.floor(Math.random() * 400);
    await page.mouse.wheel(0, delta);
    await sleep(300 + Math.floor(Math.random() * 500));
    const y = await page.evaluate(function readScrollY() {
      return window.scrollY;
    });
    if (y === last) break;
    last = y;
  }
}

/**
 * Scrolls the lazy-loaded Maps review list: walks up from the first review card
 * (or `[role="main"]`) to the nearest scrollable ancestor and advances `scrollTop`.
 * If none is found, sends wheel events over the main pane. Returns scroll delta in px,
 * or `1` when only wheel fallback ran (unknown delta).
 */
export async function scrollReviewFeed(page: Page): Promise<number> {
  const delta = await page.evaluate(function scrollReviewFeedStep() {
    let card = document.querySelector("div.jftiEf[data-review-id]");
    if (!card) card = document.querySelector("[data-review-id].jftiEf");
    if (!card) card = document.querySelector('div[data-review-id][jsaction*="review.in"]');
    if (!card) card = document.querySelector('div[data-review-id][jsaction*="review.out"]');
    if (!card) card = document.querySelector("div[data-review-id]");
    if (!card) card = document.querySelector("div.jftiEf");
    let el = card;
    if (!el) el = document.querySelector('[role="main"]');
    while (el) {
      const st = window.getComputedStyle(el);
      const oy = st.overflowY;
      if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight + 40) {
        const before = el.scrollTop;
        el.scrollTop = Math.min(el.scrollHeight, before + Math.floor(el.clientHeight * 0.82));
        return el.scrollTop - before;
      }
      el = el.parentElement;
    }
    return 0;
  });

  if (delta > 0) return delta;

  const main = page.locator('[role="main"]').first();
  if ((await main.count()) === 0) return 0;
  const box = await main.boundingBox();
  if (!box) return 0;
  await page.mouse.move(box.x + Math.min(box.width - 12, 160), box.y + box.height * 0.42);
  for (let i = 0; i < 10; i += 1) {
    await page.mouse.wheel(0, 480 + Math.floor(Math.random() * 120));
    await sleep(100 + Math.floor(Math.random() * 90));
  }
  return 1;
}

/**
 * Walks the review list scroll container toward the bottom in steps so Maps lazy-loads
 * older reviews (`scrollHeight` grows as new rows mount).
 */
export async function scrollReviewPanelForLazyLoad(
  page: Page,
  opts?: { maxSteps?: number; pauseMs?: number },
): Promise<void> {
  const maxSteps = opts?.maxSteps ?? 28;
  const pauseMs = opts?.pauseMs ?? 260;
  let lastHeight = 0;
  let idleBottomStreak = 0;
  for (let step = 0; step < maxSteps; step += 1) {
    const { scrollHeight, delta, nearBottom } = await page.evaluate(function scrollReviewLazyStep() {
      let card = document.querySelector("div.jftiEf[data-review-id]");
      if (!card) card = document.querySelector("[data-review-id].jftiEf");
      if (!card) card = document.querySelector('div[data-review-id][jsaction*="review.in"]');
      if (!card) card = document.querySelector('div[data-review-id][jsaction*="review.out"]');
      if (!card) card = document.querySelector("div[data-review-id]");
      if (!card) card = document.querySelector("div.jftiEf");
      let el = card;
      if (!el) el = document.querySelector('[role="main"]');
      while (el) {
        const st = window.getComputedStyle(el);
        const oy = st.overflowY;
        if ((oy === "auto" || oy === "scroll" || oy === "overlay") && el.scrollHeight > el.clientHeight + 24) {
          const before = el.scrollTop;
          const maxTop = el.scrollHeight - el.clientHeight;
          const chunk = Math.max(180, Math.floor(el.clientHeight * 0.72));
          el.scrollTop = Math.min(maxTop, before + chunk);
          const nb = el.scrollTop >= maxTop - 12;
          return { scrollHeight: el.scrollHeight, delta: el.scrollTop - before, nearBottom: nb };
        }
        el = el.parentElement;
      }
      return { scrollHeight: 0, delta: 0, nearBottom: true };
    });

    await sleep(pauseMs + Math.floor(Math.random() * 120));

    if (scrollHeight > 0 && scrollHeight === lastHeight && nearBottom && delta < 6) {
      idleBottomStreak += 1;
      if (idleBottomStreak >= 3) break;
    } else {
      idleBottomStreak = 0;
    }
    lastHeight = scrollHeight;
  }
}

/**
 * Scrolls the **left place-details column** with the mouse wheel so Overview / Reviews tabs
 * and the rating block (below the fold on many layouts) enter the DOM.
 */
export async function scrollMapsPlacePanelDown(page: Page, steps = 20): Promise<void> {
  const addr = page.locator('button[data-item-id="address"]').first();
  if ((await addr.count()) > 0) {
    await addr.click({ timeout: 5_000 }).catch(() => undefined);
    await sleep(250);
  } else {
    const h = page.locator("h1.DUwDvf").first();
    if ((await h.count()) > 0) {
      await h.click({ timeout: 5_000 }).catch(() => undefined);
      await sleep(250);
    }
  }

  const vp = page.viewportSize();
  const x = vp ? Math.min(440, Math.max(80, Math.floor(vp.width * 0.2))) : 320;
  const y = vp ? Math.floor(vp.height * 0.42) : 480;
  await page.mouse.move(x, y);
  for (let k = 0; k < 6; k += 1) {
    await page.keyboard.press("ArrowDown");
    await sleep(90);
  }
  for (let i = 0; i < steps; i += 1) {
    await page.mouse.wheel(0, 420 + Math.floor(Math.random() * 180));
    await sleep(160 + Math.floor(Math.random() * 100));
  }
}

/**
 * Scrolls the first element matching selector into view.
 * @param page - Playwright page
 * @param selector - CSS selector
 */
export async function scrollIntoView(page: Page, selector: string): Promise<void> {
  const loc = page.locator(selector).first();
  if (await loc.count()) {
    await loc.scrollIntoViewIfNeeded().catch(() => undefined);
  }
}

/**
 * Waits for a selector with timeout; returns false if not found (no throw).
 * @param page - Playwright page
 * @param selector - CSS selector
 * @param timeoutMs - Timeout in milliseconds
 */
export async function waitForSelector(
  page: Page,
  selector: string,
  timeoutMs = 10_000,
): Promise<boolean> {
  try {
    await page.waitForSelector(selector, { timeout: timeoutMs, state: "visible" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Moves the mouse near the element then clicks and waits briefly.
 * @param page - Playwright page
 * @param selector - CSS selector
 */
export async function clickAndWait(page: Page, selector: string): Promise<void> {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0) return;
  const box = await loc.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2 + Math.random() * 8 - 4, box.y + box.height / 2 + Math.random() * 8 - 4, {
      steps: 5 + Math.floor(Math.random() * 8),
    });
  }
  await loc.click({ timeout: 5000 }).catch(() => undefined);
  await actionJitter();
}

/**
 * Clicks a Playwright locator with mouse movement jitter.
 * @param page - Playwright page
 * @param locator - Target locator
 */
export async function clickLocatorAndWait(page: Page, locator: Locator): Promise<void> {
  if ((await locator.count()) === 0) return;
  const box = await locator.first().boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
  }
  await locator.first().click({ timeout: 5000 }).catch(() => undefined);
  await actionJitter();
}

/**
 * Expands common "See more" / "View all" controls (best-effort).
 * @param page - Playwright page
 */
export async function expandAllSections(page: Page): Promise<void> {
  const patterns = [
    page.getByText("See more", { exact: false }),
    page.getByText("View all", { exact: false }),
    page.locator(SELECTORS.ui.seeMore),
  ];
  for (const loc of patterns) {
    const count = await loc.count().catch(() => 0);
    for (let i = 0; i < Math.min(count, 8); i += 1) {
      await clickLocatorAndWait(page, loc.nth(i)).catch(() => undefined);
    }
  }
}

/**
 * Returns the Maps place panel to the Overview tab after Reviews / Photos.
 */
export async function returnToOverviewTab(page: Page): Promise<void> {
  for (const sel of [
    'button[role="tab"][aria-label*="Overview" i]',
    'button[role="tab"][data-tab-index="0"]',
  ]) {
    const loc = page.locator(sel).first();
    if (await loc.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await loc.click({ timeout: 4_000 }).catch(() => undefined);
      await sleep(700);
      return;
    }
  }
  const tabs = page.locator('button[role="tab"]');
  const n = await tabs.count();
  for (let i = 0; i < n; i += 1) {
    const label = ((await tabs.nth(i).innerText().catch(() => "")) || "").trim();
    if (/^overview$/i.test(label)) {
      await tabs.nth(i).click({ timeout: 4_000 }).catch(() => undefined);
      await sleep(700);
      return;
    }
  }
}

/**
 * Dismisses common cookie / sign-in overlays (best-effort).
 * @param page - Playwright page
 */
export async function dismissDialogs(page: Page): Promise<void> {
  const accept = page.getByRole("button", { name: /Accept all|I agree|Accept/i });
  if (await accept.count()) {
    await accept.first().click({ timeout: 3000 }).catch(() => undefined);
  }
  const close = page.locator(SELECTORS.ui.closeDialog).first();
  if (await close.count()) {
    await close.click({ timeout: 2000 }).catch(() => undefined);
  }
}

/**
 * Returns trimmed innerText for the first matching selector, or null.
 * @param page - Playwright page
 * @param selector - CSS selector
 */
export async function extractText(page: Page, selector: string, timeoutMs = 6_000): Promise<string | null> {
  const loc = page.locator(selector).first();
  if ((await loc.count()) === 0) return null;
  const t = await loc.innerText({ timeout: timeoutMs }).catch(() => null);
  return t?.trim() ?? null;
}
