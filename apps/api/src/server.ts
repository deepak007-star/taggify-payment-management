import { createApp } from "./app.js";
import { pool } from "./db/client.js";
import { env } from "./env.js";
import { startKeepAlive } from "./lib/keep-alive.js";
import { purgeExpiredSessions } from "./lib/sessions.js";

const app = createApp();

app.listen(env.API_PORT, () => {
  console.log(`Taggify API listening on http://localhost:${env.API_PORT}`);
});

// Open the first database connection now so the first request does not wait for it.
pool.query("select 1").catch((err) => console.error("Database warm-up failed", err.message));

// On Render, ping the public health URL so the free instance does not spin down.
startKeepAlive();

// Housekeeping: drop expired sessions once an hour.
setInterval(() => {
  purgeExpiredSessions().catch((err) => console.error("Session purge failed", err));
}, 60 * 60 * 1000).unref();
