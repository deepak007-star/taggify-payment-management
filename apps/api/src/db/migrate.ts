import { migrate } from "drizzle-orm/node-postgres/migrator";
import { resolve } from "node:path";
import { db, pool } from "./client.js";

export async function runMigrations() {
  await migrate(db, { migrationsFolder: resolve(import.meta.dirname, "migrations") });
}

const isMain = process.argv[1] && import.meta.filename === resolve(process.argv[1]);
if (isMain) {
  runMigrations()
    .then(() => {
      console.log("Migrations applied.");
      return pool.end();
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
