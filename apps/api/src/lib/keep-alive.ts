import { env } from "../env.js";

/**
 * Render's free web services spin down after 15 minutes without inbound traffic. Only
 * requests arriving through the public URL count, so the API calls its own health
 * endpoint there on a timer. Does nothing unless a public URL is known, which keeps
 * local development and tests quiet.
 */

const PING_TIMEOUT_MS = 30_000;

function keepAliveUrls(): string[] {
  if (env.KEEP_ALIVE_URLS) {
    return env.KEEP_ALIVE_URLS.split(",")
      .map((u) => u.trim())
      .filter(Boolean);
  }
  if (env.RENDER_EXTERNAL_URL) {
    return [`${env.RENDER_EXTERNAL_URL.replace(/\/+$/, "")}/api/health`];
  }
  return [];
}

async function ping(url: string): Promise<void> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(PING_TIMEOUT_MS) });
    if (!res.ok) console.error(`Keep-alive ping to ${url} returned ${res.status}`);
    // Drain the body so the connection is released.
    await res.arrayBuffer().catch(() => undefined);
  } catch (err) {
    console.error(`Keep-alive ping to ${url} failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function startKeepAlive(): void {
  const urls = keepAliveUrls();
  if (urls.length === 0) return;

  console.log(`Keep-alive: pinging ${urls.join(", ")} every ${env.KEEP_ALIVE_MINUTES} min`);
  setInterval(() => {
    for (const url of urls) void ping(url);
  }, env.KEEP_ALIVE_MINUTES * 60 * 1000).unref();
}
