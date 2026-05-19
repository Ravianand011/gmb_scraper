import fs from "node:fs";
import path from "node:path";
import type { GmbProfile, Review } from "../types/gmb";

/** One review row in `gmbreview.json` (includes place context). */
export interface GmbReviewJsonEntry extends Review {
  profileId: string;
  profileUrl: string;
  placeName: string;
  profileScrapedAt: string;
}

export interface GmbReviewJsonFile {
  updatedAt: string;
  reviews: GmbReviewJsonEntry[];
}

const FILE_NAME = "gmbreview.json";

function filePath(): string {
  return path.join(process.cwd(), FILE_NAME);
}

function toEntries(profile: GmbProfile): GmbReviewJsonEntry[] {
  const placeName = profile.basicInfo.name || profile.id;
  return profile.reviews.map((r) => ({
    ...r,
    profileId: profile.id,
    profileUrl: profile.url,
    placeName,
    profileScrapedAt: profile.scrapedAt,
  }));
}

/**
 * Merges this profile's reviews into `gmbreview.json` at the process cwd (the `gmb/` root when using CLI or Docker WORKDIR).
 * Re-scraping the same profile replaces prior rows for that `profileId` so the file does not duplicate place reviews.
 */
export function syncGmbReviewJsonFile(profile: GmbProfile): void {
  const p = filePath();
  let data: GmbReviewJsonFile = { updatedAt: new Date().toISOString(), reviews: [] };
  if (fs.existsSync(p)) {
    try {
      const raw = fs.readFileSync(p, "utf8");
      const parsed = JSON.parse(raw) as Partial<GmbReviewJsonFile>;
      if (Array.isArray(parsed.reviews)) data.reviews = parsed.reviews as GmbReviewJsonEntry[];
    } catch {
      /* keep empty */
    }
  }

  const pid = profile.id;
  const without = data.reviews.filter((r) => r.profileId !== pid);
  const merged = [...without, ...toEntries(profile)];
  const out: GmbReviewJsonFile = {
    updatedAt: new Date().toISOString(),
    reviews: merged,
  };
  fs.writeFileSync(p, `${JSON.stringify(out, null, 2)}\n`, "utf8");
}
