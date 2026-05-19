import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { profiles } from "../db/schema";
import type { GmbProfile } from "../types/gmb";
import { resolveEnvPath } from "../utils/paths";

/**
 * Resolves the configured output directory (creates it).
 */
export function getOutputDir(): string {
  const d = resolveEnvPath(process.env.OUTPUT_DIR, "output");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

/**
 * Writes one or all profiles as JSON files under OUTPUT_DIR.
 * @param profileId - Specific profile id, or omit for all rows
 */
export function exportToJson(profileId?: string): string[] {
  const db = getDb();
  const outDir = getOutputDir();
  const written: string[] = [];
  const rows =
    profileId !== undefined
      ? db.select().from(profiles).where(eq(profiles.id, profileId)).all()
      : db.select().from(profiles).all();

  for (const row of rows) {
    const raw = JSON.parse(row.rawJson) as GmbProfile;
    const slug = (raw.basicInfo.name || "profile").replace(/[^\w\-]+/g, "_").slice(0, 80);
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const file = path.join(outDir, `${slug}_${row.id}_${stamp}.json`);
    fs.writeFileSync(file, JSON.stringify(raw, null, 2), "utf8");
    written.push(file);
  }
  return written;
}
