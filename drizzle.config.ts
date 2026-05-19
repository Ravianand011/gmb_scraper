import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const dbPath = process.env.DB_PATH ?? "./data/gmb.db";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: dbPath.startsWith("file:") ? dbPath : `file:${dbPath}`,
  },
});
