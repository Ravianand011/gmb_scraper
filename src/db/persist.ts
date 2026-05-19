import { eq, inArray } from "drizzle-orm";
import { syncGmbReviewJsonFile } from "../export/gmbreviewJson";
import type { GmbProfile } from "../types/gmb";
import { getDb } from "./client";
import {
  attributes,
  courses,
  events,
  photos,
  posts,
  products,
  profiles,
  qa,
  reviews,
  services,
} from "./schema";

/** Last row wins. Prevents duplicate PK inserts within one scrape batch. */
function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    map.set(item.id, item);
  }
  return [...map.values()];
}

/**
 * Review/photo/post ids are global PKs in SQLite. The same Maps place scraped under
 * two profile ids (different URL shapes) reuses the same Google ids — delete by id
 * before insert so rows move to the current profile instead of UNIQUE failures.
 */
function deleteGlobalChildIds(
  tx: Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0],
  table: typeof reviews | typeof photos | typeof posts | typeof qa,
  ids: string[],
): void {
  if (!ids.length) return;
  const unique = [...new Set(ids)];
  if (unique.length <= 300) {
    tx.delete(table).where(inArray(table.id, unique)).run();
    return;
  }
  for (let i = 0; i < unique.length; i += 300) {
    const chunk = unique.slice(i, i + 300);
    tx.delete(table).where(inArray(table.id, chunk)).run();
  }
}

/**
 * Persists a full profile graph: replaces existing rows for the same profile id.
 * @param profile - Complete profile DTO
 * @param status - Row status (e.g. done, failed)
 */
export function persistProfile(profile: GmbProfile, status = "done"): void {
  const db = getDb();
  const pid = profile.id;
  const reviewRows = dedupeById(profile.reviews);
  const photoRows = dedupeById(profile.photos);
  const postRows = dedupeById(profile.posts);
  const qaRows = dedupeById(profile.qa);
  const stored: GmbProfile = {
    ...profile,
    reviews: reviewRows,
    photos: photoRows,
    posts: postRows,
    qa: qaRows,
  };

  db.transaction((tx) => {
    deleteGlobalChildIds(
      tx,
      reviews,
      reviewRows.map((r) => r.id),
    );
    deleteGlobalChildIds(
      tx,
      photos,
      photoRows.map((p) => p.id),
    );
    deleteGlobalChildIds(
      tx,
      posts,
      postRows.map((p) => p.id),
    );
    deleteGlobalChildIds(
      tx,
      qa,
      qaRows.map((q) => q.id),
    );

    tx.delete(reviews).where(eq(reviews.profileId, pid)).run();
    tx.delete(photos).where(eq(photos.profileId, pid)).run();
    tx.delete(services).where(eq(services.profileId, pid)).run();
    tx.delete(products).where(eq(products.profileId, pid)).run();
    tx.delete(events).where(eq(events.profileId, pid)).run();
    tx.delete(posts).where(eq(posts.profileId, pid)).run();
    tx.delete(qa).where(eq(qa.profileId, pid)).run();
    tx.delete(attributes).where(eq(attributes.profileId, pid)).run();
    tx.delete(courses).where(eq(courses.profileId, pid)).run();
    tx.delete(profiles).where(eq(profiles.id, pid)).run();

    tx.insert(profiles)
      .values({
        id: pid,
        url: profile.url,
        name: profile.basicInfo.name,
        category: JSON.stringify(profile.basicInfo.category),
        address: profile.basicInfo.address,
        phone: profile.basicInfo.phone,
        website: profile.basicInfo.website,
        rating: String(profile.basicInfo.rating),
        totalReviews: String(profile.basicInfo.totalReviews),
        scrapedAt: profile.scrapedAt,
        rawJson: JSON.stringify(stored),
        status,
      })
      .run();

    for (const r of reviewRows) {
      tx.insert(reviews)
        .values({
          id: r.id,
          profileId: pid,
          authorName: r.authorName,
          rating: String(r.rating),
          text: r.text,
          date: r.date,
          ownerReply: r.ownerReply ? JSON.stringify(r.ownerReply) : null,
          photos: JSON.stringify(r.photos),
        })
        .run();
    }

    for (const p of photoRows) {
      tx.insert(photos)
        .values({
          id: p.id,
          profileId: pid,
          url: p.url,
          category: p.category,
          localPath: p.localPath ?? null,
          uploadedAt: p.uploadedAt ?? null,
        })
        .run();
    }

    let si = 0;
    for (const s of profile.services) {
      si += 1;
      tx.insert(services)
        .values({
          id: `${pid}-svc-${si}`,
          profileId: pid,
          name: s.name,
          description: s.description ?? null,
          price: s.price ?? null,
          category: s.category ?? null,
        })
        .run();
    }

    let pi = 0;
    for (const p of profile.products) {
      pi += 1;
      tx.insert(products)
        .values({
          id: `${pid}-prd-${pi}`,
          profileId: pid,
          name: p.name,
          description: p.description ?? null,
          price: p.price ?? null,
          imageUrl: p.imageUrl ?? null,
        })
        .run();
    }

    let ei = 0;
    for (const e of profile.events) {
      ei += 1;
      tx.insert(events)
        .values({
          id: `${pid}-evt-${ei}`,
          profileId: pid,
          title: e.title,
          startDate: e.startDate,
          endDate: e.endDate ?? null,
          description: e.description ?? null,
          imageUrl: e.imageUrl ?? null,
        })
        .run();
    }

    for (const p of postRows) {
      tx.insert(posts)
        .values({
          id: p.id,
          profileId: pid,
          type: p.type,
          text: p.text,
          imageUrl: p.imageUrl ?? null,
          publishedAt: p.publishedAt,
          ctaUrl: p.ctaUrl ?? null,
        })
        .run();
    }

    for (const q of qaRows) {
      tx.insert(qa)
        .values({
          id: q.id,
          profileId: pid,
          question: q.question,
          questionAuthor: q.questionAuthor,
          questionDate: q.questionDate,
          answers: JSON.stringify(q.answers),
        })
        .run();
    }

    let ai = 0;
    for (const a of profile.attributes) {
      ai += 1;
      tx.insert(attributes)
        .values({
          id: `${pid}-attr-${ai}`,
          profileId: pid,
          category: a.category,
          name: a.name,
          value: typeof a.value === "boolean" ? (a.value ? "true" : "false") : a.value,
        })
        .run();
    }

    let ci = 0;
    for (const c of profile.courses) {
      ci += 1;
      tx.insert(courses)
        .values({
          id: `${pid}-crs-${ci}`,
          profileId: pid,
          name: c.name,
          description: c.description ?? null,
          price: c.price ?? null,
          schedule: c.schedule ?? null,
          imageUrl: c.imageUrl ?? null,
        })
        .run();
    }
  });

  syncGmbReviewJsonFile(stored);
}
