import fs from "node:fs";
import path from "node:path";
import axios from "axios";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { photos } from "../db/schema";
import { createChildLogger } from "../utils/logger";
import { resolveEnvPath } from "../utils/paths";

const log = createChildLogger("downloadPhotos");

/**
 * Returns configured photos root directory.
 */
export function getPhotosDir(): string {
  return resolveEnvPath(process.env.PHOTOS_DIR, "photos");
}

/**
 * Downloads all photo URLs for a profile and updates localPath in the database.
 * @param profileId - Profile primary key
 */
export async function downloadPhotosForProfile(profileId: string): Promise<number> {
  const db = getDb();
  const root = getPhotosDir();
  const dir = path.join(root, profileId);
  fs.mkdirSync(dir, { recursive: true });

  const rows = db.select().from(photos).where(eq(photos.profileId, profileId)).all();
  let count = 0;
  for (const row of rows) {
    const dest = path.join(dir, `${row.id}.jpg`);
    if (fs.existsSync(dest)) {
      db.update(photos).set({ localPath: dest }).where(eq(photos.id, row.id)).run();
      count += 1;
      continue;
    }
    try {
      const res = await axios.get<ArrayBuffer>(row.url, { responseType: "arraybuffer", timeout: 60_000 });
      fs.writeFileSync(dest, Buffer.from(res.data));
      db.update(photos).set({ localPath: dest }).where(eq(photos.id, row.id)).run();
      count += 1;
    } catch (e) {
      log.warn({ id: row.id, err: String(e) }, "photo download failed");
    }
  }
  return count;
}
