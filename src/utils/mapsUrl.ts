import { createHash } from "node:crypto";

/**
 * Turns a bare user input into an absolute http(s) URL string.
 */
export function normalizeMapsUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed.startsWith("http")) return `https://${trimmed}`;
  return trimmed;
}

/**
 * Stable Google place key from a Maps URL (same place → same key even if `g_ep` etc. differs).
 */
export function placeKeyFromMapsUrl(input: string): string {
  const url = normalizeMapsUrl(input);
  let decoded = url;
  try {
    decoded = decodeURIComponent(url);
  } catch {
    /* keep url */
  }

  const hex = decoded.match(/!1s(0x[a-f0-9]+:0x[a-f0-9]+)/i);
  if (hex?.[1]) return hex[1].toLowerCase();

  const g = decoded.match(/\/g\/([a-z0-9_-]+)/i);
  if (g?.[1]) return `g/${g[1]}`;

  try {
    const cid = new URL(url).searchParams.get("cid");
    if (cid) return `cid:${cid}`;
  } catch {
    /* ignore */
  }

  return url;
}

/**
 * Profile id (md5 hex) from Maps URL — keyed by place, not full query string.
 */
export function profileIdFromMapsUrl(input: string): string {
  return createHash("md5").update(placeKeyFromMapsUrl(input)).digest("hex");
}

/**
 * If the URL is a Google **Search** page carrying a Knowledge Graph `kgmid`
 * (e.g. local pack / entity links), rewrite to a Google **Maps** URL that
 * loads the same entity. Otherwise returns the input unchanged.
 *
 * @see https://www.google.com/search?...&kgmid=/g/... — not a Maps DOM; Maps expects `/maps` or `maps?cid=`.
 */
export function resolveScrapeTargetUrl(absoluteUrl: string): string {
  try {
    const url = new URL(absoluteUrl);
    const host = url.hostname.replace(/^www\./, "");
    if (!host.startsWith("google.") || !url.pathname.startsWith("/search")) {
      return absoluteUrl;
    }
    const raw = url.searchParams.get("kgmid");
    if (!raw || raw.length < 2) return absoluteUrl;
    const mid = raw.startsWith("/") ? raw : `/${raw}`;
    return `https://www.google.com/maps?q=kgmid%3A${encodeURIComponent(mid)}`;
  } catch {
    return absoluteUrl;
  }
}
