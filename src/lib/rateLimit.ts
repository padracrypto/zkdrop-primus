/**
 * Fixed-window limiter held in memory. Each server instance counts separately and a cold
 * start resets it, so this slows abuse on serverless hosting but is not a hard quota.
 */
const WINDOW_MS = 60_000;
const LIMIT = 10;
const MAX_KEYS = 10_000;

const hits = new Map<string, { count: number; resetAt: number }>();

/** Returns 0 if allowed, otherwise the number of seconds until the caller may retry. */
export function rateLimit(key: string, now = Date.now()): number {
  let entry = hits.get(key);
  if (!entry || now >= entry.resetAt) {
    if (hits.size >= MAX_KEYS) {
      for (const [k, v] of hits) if (now >= v.resetAt) hits.delete(k);
      if (hits.size >= MAX_KEYS) hits.delete(hits.keys().next().value!); // bound memory
    }
    entry = { count: 0, resetAt: now + WINDOW_MS };
    hits.set(key, entry);
  }
  if (entry.count >= LIMIT) return Math.ceil((entry.resetAt - now) / 1000);
  entry.count++;
  return 0;
}

/**
 * Vercel overwrites these headers with the real client address. Behind any other proxy,
 * confirm it does the same, or callers can spoof their way past the limit.
 */
export function clientIp(headers: Headers): string {
  return headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
}
