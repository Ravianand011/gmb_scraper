import type { GmbProfile } from "../types/gmb";
import type { profiles } from "../db/schema";

type ProfileRow = typeof profiles.$inferSelect;

/**
 * Full scraped profile from stored `raw_json` (same shape as scrape output).
 */
export function profileFromRow(row: ProfileRow): GmbProfile {
  return JSON.parse(row.rawJson) as GmbProfile;
}

/**
 * List view: metadata + counts, no stringified `rawJson` blob.
 */
export function profileListItem(row: ProfileRow) {
  const profile = profileFromRow(row);
  return {
    id: profile.id,
    url: profile.url,
    scrapedAt: profile.scrapedAt,
    status: row.status,
    basicInfo: profile.basicInfo,
    counts: {
      reviews: profile.reviews.length,
      photos: profile.photos.length,
      services: profile.services.length,
      products: profile.products.length,
      posts: profile.posts.length,
    },
  };
}
