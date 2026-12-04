import { createApp } from "./app.js";
import { env } from "./env.js";
import { purgeExpiredSessions } from "./lib/sessions.js";

const app = createApp();

app.listen(env.API_PORT, () => {
  console.log(`Taggify API listening on http://localhost:${env.API_PORT}`);
});

// Housekeeping: drop expired sessions once an hour.
setInterval(() => {
  purgeExpiredSessions().catch((err) => console.error("Session purge failed", err));
}, 60 * 60 * 1000).unref();
