import path from "node:path";
import { createObjectCsvWriter } from "csv-writer";
import { getDb } from "../db/client";
import { products, profiles, reviews, services } from "../db/schema";
import { getOutputDir } from "./toJson";

/**
 * Exports profiles, reviews, services, and products to CSV files under OUTPUT_DIR.
 */
export async function exportToCsv(): Promise<string[]> {
  const db = getDb();
  const outDir = getOutputDir();
  const written: string[] = [];

  const profRows = db.select().from(profiles).all();
  const profPath = path.join(outDir, "profiles.csv");
  const pw = createObjectCsvWriter({
    path: profPath,
    header: [
      { id: "id", title: "id" },
      { id: "url", title: "url" },
      { id: "name", title: "name" },
      { id: "rating", title: "rating" },
      { id: "totalReviews", title: "totalReviews" },
      { id: "scrapedAt", title: "scrapedAt" },
      { id: "status", title: "status" },
    ],
  });
  await pw.writeRecords(
    profRows.map((r) => ({
      id: r.id,
      url: r.url,
      name: r.name,
      rating: r.rating,
      totalReviews: r.totalReviews,
      scrapedAt: r.scrapedAt,
      status: r.status,
    })),
  );
  written.push(profPath);

  const revRows = db.select().from(reviews).all();
  const revPath = path.join(outDir, "reviews.csv");
  const rw = createObjectCsvWriter({
    path: revPath,
    header: [
      { id: "id", title: "id" },
      { id: "profileId", title: "profileId" },
      { id: "authorName", title: "authorName" },
      { id: "rating", title: "rating" },
      { id: "text", title: "text" },
      { id: "date", title: "date" },
    ],
  });
  await rw.writeRecords(revRows);
  written.push(revPath);

  const svcRows = db.select().from(services).all();
  const svcPath = path.join(outDir, "services.csv");
  const sw = createObjectCsvWriter({
    path: svcPath,
    header: [
      { id: "id", title: "id" },
      { id: "profileId", title: "profileId" },
      { id: "name", title: "name" },
      { id: "description", title: "description" },
      { id: "price", title: "price" },
    ],
  });
  await sw.writeRecords(svcRows);
  written.push(svcPath);

  const prdRows = db.select().from(products).all();
  const prdPath = path.join(outDir, "products.csv");
  const prw = createObjectCsvWriter({
    path: prdPath,
    header: [
      { id: "id", title: "id" },
      { id: "profileId", title: "profileId" },
      { id: "name", title: "name" },
      { id: "price", title: "price" },
      { id: "imageUrl", title: "imageUrl" },
    ],
  });
  await prw.writeRecords(prdRows);
  written.push(prdPath);

  return written;
}
