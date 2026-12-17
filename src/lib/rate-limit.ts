/**
 * In-memory, per-process rate limiting for the contact endpoint.
 *
 * Two budgets per client: `maxRequests` counts every call (so invalid submissions can't be
 * hammered) and `maxSends` counts only emails actually dispatched (so a visitor who mistypes
 * a few times isn't locked out). A process-wide `globalMaxSends` caps total email volume even
 * if an attacker rotates IPs. Expired buckets are swept, and the map has a hard size cap, so
 * memory stays bounded on a long-running PM2 process.
 */

type Bucket = { requests: number; sends: number; resetAt: number };

export type RateLimiterOptions = {
  windowMs: number;
  maxRequests: number;
  maxSends: number;
  globalMaxSends: number;
  /** Hard cap on tracked clients; oldest entries are evicted beyond it. */
  maxEntries?: number;
  now?: () => number;
};

export type RateLimitCheck = {
  limited: boolean;
  /** Call after an email is actually sent. */
  recordSend: () => void;
};

export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, maxRequests, maxSends, globalMaxSends, maxEntries = 10_000, now = Date.now } = options;
  const buckets = new Map<string, Bucket>();
  let global = { sends: 0, resetAt: now() + windowMs };
  let nextSweepAt = now() + windowMs;

  function sweep(time: number) {
    for (const [key, bucket] of buckets) {
      if (time > bucket.resetAt) buckets.delete(key);
    }
    nextSweepAt = time + windowMs;
  }

  function check(clientKey: string): RateLimitCheck {
    const time = now();
    if (time >= nextSweepAt) sweep(time);
    if (time > global.resetAt) global = { sends: 0, resetAt: time + windowMs };

    let bucket = buckets.get(clientKey);
    if (!bucket || time > bucket.resetAt) {
      if (bucket) buckets.delete(clientKey);
      if (buckets.size >= maxEntries) {
        sweep(time);
        // Still full: evict the oldest insertion (Map iterates in insertion order).
        if (buckets.size >= maxEntries) {
          const oldest = buckets.keys().next().value;
          if (oldest !== undefined) buckets.delete(oldest);
        }
      }
      bucket = { requests: 0, sends: 0, resetAt: time + windowMs };
      buckets.set(clientKey, bucket);
    }

    bucket.requests += 1;
    const target = bucket;
    const limited =
      bucket.requests > maxRequests || bucket.sends >= maxSends || global.sends >= globalMaxSends;

    return {
      limited,
      recordSend: () => {
        target.sends += 1;
        global.sends += 1;
      },
    };
  }

  return { check, size: () => buckets.size };
}
