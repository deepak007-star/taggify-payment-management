import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";
import { resolve } from "node:path";

// drizzle-kit bundles this file, so import.meta.dirname is not reliable here.
// It is always run from apps/api (pnpm --filter), so resolve from the working directory.
config({ path: resolve(process.cwd(), "../../.env") });

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgres://taggify:taggify_dev@localhost:5436/taggify",
  },
  strict: true,
  verbose: true,
});
