import { hash } from "@node-rs/argon2";
import { eq, and, isNull } from "drizzle-orm";
import { db, pool } from "./client.js";
import { users } from "./schema.js";
import { env } from "../env.js";

/** Creates the first Super Admin from SEED_ADMIN_* if no Super Admin exists yet. */
export async function seed() {
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, "super_admin"), isNull(users.deletedAt)))
    .limit(1);

  if (existing.length > 0) {
    console.log("A Super Admin already exists; nothing to seed.");
    return;
  }

  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) {
    throw new Error("SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env to seed the first user.");
  }

  const passwordHash = await hash(env.SEED_ADMIN_PASSWORD);
  const [created] = await db
    .insert(users)
    .values({
      name: env.SEED_ADMIN_NAME,
      email: env.SEED_ADMIN_EMAIL.toLowerCase(),
      passwordHash,
      role: "super_admin",
      status: "active",
    })
    .returning({ id: users.id, email: users.email });

  console.log(`Created Super Admin ${created?.email}`);
}

seed()
  .then(() => pool.end())
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
