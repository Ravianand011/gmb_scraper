import type { Page } from "playwright";
import { createChildLogger } from "../utils/logger";
import { clickAndWait, waitForSelector } from "../browser/helpers";
import { SELECTORS } from "../config/selectors";
import type { DayHours, HolidayHour, HoursData, MoreHours } from "../types/gmb";

const log = createChildLogger("hours");

/**
 * Scrapes regular / holiday / more hours sections when present.
 */
export async function scrapeHours(page: Page, _profileUrl: string): Promise<HoursData> {
  const empty: HoursData = { regularHours: [], holidayHours: [], moreHoursTypes: [] };
  try {
    await clickAndWait(page, SELECTORS.hours.expandButton);
    await waitForSelector(page, SELECTORS.hours.tableRows, 5000).catch(() => false);

    const regularHours: DayHours[] = [];
    const rows = page.locator(SELECTORS.hours.tableRows);
    const n = await rows.count();
    for (let i = 0; i < n; i += 1) {
      const text = await rows.nth(i).innerText().catch(() => "");
      const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;
      const day = lines[0] ?? "";
      const rest = lines.slice(1).join(" ");
      const closed = /closed/i.test(rest) && !/\d/.test(rest);
      const open24 = /24\s*hour|open 24/i.test(rest);
      const periods: { open: string; close: string }[] = [];
      if (open24) periods.push({ open: "00:00", close: "24:00" });
      else {
        const range = rest.match(/(\d{1,2}:\d{2}\s*(?:AM|PM)?)\s*[–-]\s*(\d{1,2}:\d{2}\s*(?:AM|PM)?)/i);
        if (range) periods.push({ open: range[1]!.trim(), close: range[2]!.trim() });
      }
      regularHours.push({ day, periods, closed: closed && periods.length === 0 });
    }

    const holidayHours: HolidayHour[] = [];
    const holidayBlock = page.getByText(/Holiday|Special hours/i).first();
    if (await holidayBlock.count()) {
      const blockText = await holidayBlock.locator("..").innerText().catch(() => "");
      blockText.split("\n").forEach((line) => {
        const t = line.trim();
        if (/\d{4}/.test(t)) {
          holidayHours.push({
            date: t,
            open: null,
            close: null,
            closed: /closed/i.test(t),
            name: t,
          });
        }
      });
    }

    const moreHoursTypes: MoreHours[] = [];
    return { regularHours, holidayHours, moreHoursTypes };
  } catch (e) {
    log.warn({ err: String(e) }, "hours scrape failed");
    return empty;
  }
}
