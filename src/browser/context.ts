import type { Browser, BrowserContext, Page } from "playwright";
import { pickUserAgent, pickViewport } from "./launcher";

export interface ContextOptions {
  /** Optional HTTP/S proxy server URL */
  proxyUrl?: string;
  /** Override default user agent */
  userAgent?: string;
  /** Override default viewport */
  viewport?: { width: number; height: number };
}

/**
 * Creates a new browser context with realistic headers and optional proxy.
 */
export async function createBrowserContext(
  browser: Browser,
  options: ContextOptions = {},
): Promise<BrowserContext> {
  const userAgent = options.userAgent ?? pickUserAgent();
  const picked = options.viewport ?? pickViewport();
  const viewport = {
    width: Math.max(picked.width, 1600),
    height: Math.max(picked.height, 900),
  };
  const proxy =
    options.proxyUrl !== undefined && options.proxyUrl.length > 0
      ? { server: options.proxyUrl }
      : undefined;

  const context = await browser.newContext({
    userAgent,
    viewport,
    locale: "en-US",
    timezoneId: "America/New_York",
    proxy,
    extraHTTPHeaders: {
      "Accept-Language": "en-US,en;q=0.9",
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "Upgrade-Insecure-Requests": "1",
    },
  });

  return context;
}

/**
 * Opens a new page in the given context.
 */
export async function createPage(context: BrowserContext): Promise<Page> {
  return context.newPage();
}
