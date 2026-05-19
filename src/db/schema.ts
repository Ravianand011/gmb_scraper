import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable(
  "profiles",
  {
    id: text("id").primaryKey(),
    url: text("url").notNull(),
    name: text("name").notNull().default(""),
    category: text("category").notNull().default("[]"),
    address: text("address").notNull().default(""),
    phone: text("phone").notNull().default(""),
    website: text("website").notNull().default(""),
    rating: text("rating").notNull().default("0"),
    totalReviews: text("total_reviews").notNull().default("0"),
    scrapedAt: text("scraped_at").notNull(),
    rawJson: text("raw_json").notNull(),
    status: text("status").notNull().default("done"),
  },
  (t) => [index("profiles_url_idx").on(t.url)],
);

export const reviews = sqliteTable(
  "reviews",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    authorName: text("author_name").notNull().default(""),
    rating: text("rating").notNull().default("0"),
    text: text("text").notNull().default(""),
    date: text("date").notNull().default(""),
    ownerReply: text("owner_reply"),
    photos: text("photos").notNull().default("[]"),
  },
  (t) => [index("reviews_profile_idx").on(t.profileId)],
);

export const photos = sqliteTable(
  "photos",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    category: text("category").notNull().default(""),
    localPath: text("local_path"),
    uploadedAt: text("uploaded_at"),
  },
  (t) => [index("photos_profile_idx").on(t.profileId)],
);

export const services = sqliteTable(
  "services",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    price: text("price"),
    category: text("category"),
  },
  (t) => [index("services_profile_idx").on(t.profileId)],
);

export const products = sqliteTable(
  "products",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    price: text("price"),
    imageUrl: text("image_url"),
  },
  (t) => [index("products_profile_idx").on(t.profileId)],
);

export const events = sqliteTable(
  "events",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    startDate: text("start_date").notNull().default(""),
    endDate: text("end_date"),
    description: text("description"),
    imageUrl: text("image_url"),
  },
  (t) => [index("events_profile_idx").on(t.profileId)],
);

export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    type: text("type").notNull().default("update"),
    text: text("text").notNull().default(""),
    imageUrl: text("image_url"),
    publishedAt: text("published_at").notNull().default(""),
    ctaUrl: text("cta_url"),
  },
  (t) => [index("posts_profile_idx").on(t.profileId)],
);

export const qa = sqliteTable(
  "qa",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    questionAuthor: text("question_author").notNull().default(""),
    questionDate: text("question_date").notNull().default(""),
    answers: text("answers").notNull().default("[]"),
  },
  (t) => [index("qa_profile_idx").on(t.profileId)],
);

export const attributes = sqliteTable(
  "attributes",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    category: text("category").notNull(),
    name: text("name").notNull(),
    value: text("value").notNull(),
  },
  (t) => [index("attributes_profile_idx").on(t.profileId)],
);

export const courses = sqliteTable(
  "courses",
  {
    id: text("id").primaryKey(),
    profileId: text("profile_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    price: text("price"),
    schedule: text("schedule"),
    imageUrl: text("image_url"),
  },
  (t) => [index("courses_profile_idx").on(t.profileId)],
);
