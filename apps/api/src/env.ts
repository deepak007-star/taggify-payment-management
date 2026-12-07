import { config } from "dotenv";
import { resolve } from "node:path";
import { z } from "zod";

// The .env file lives at the repository root and is shared by both apps.
config({ path: resolve(import.meta.dirname, "../../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().min(1),
  TEST_DATABASE_URL: z.string().optional(),
  API_PORT: z.coerce.number().int().default(4000),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  SESSION_DAYS: z.coerce.number().int().min(1).default(7),
  /** Set by Render: this service's public address. Used by the keep-alive ping. */
  RENDER_EXTERNAL_URL: z.string().optional(),
  /** Comma-separated full URLs to ping instead of this service's own health endpoint. */
  KEEP_ALIVE_URLS: z.string().optional(),
  /** Kept under Render's 15-minute idle limit. */
  KEEP_ALIVE_MINUTES: z.coerce.number().int().min(1).max(14).default(10),
  SEED_ADMIN_NAME: z.string().default("Super Admin"),
  SEED_ADMIN_EMAIL: z.string().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

/** Tests point at TEST_DATABASE_URL so they can reset tables freely. */
export const databaseUrl =
  env.NODE_ENV === "test" && env.TEST_DATABASE_URL ? env.TEST_DATABASE_URL : env.DATABASE_URL;
