/**
 * Resolve the client IP from proxy headers without trusting values the visitor controls.
 *
 * Each proxy *appends* the address it received the request from to X-Forwarded-For, so
 * only the rightmost entries were written by infrastructure we trust. The leftmost entry
 * is whatever the browser sent and can be forged freely.
 *
 * TRUSTED_PROXY_HOPS is the number of reverse proxies in front of the Node process
 * (default 1, e.g. nginx/LiteSpeed in front of server.js). The client address is then
 * the entry that many positions from the right.
 */
export function getClientIp(headers: Headers, trustedHops = readTrustedHops()): string {
  if (trustedHops > 0) {
    const chain = (headers.get('x-forwarded-for') ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (chain.length >= trustedHops) return chain[chain.length - trustedHops];

    // Some proxies set X-Real-IP to the connecting address instead of appending XFF.
    const realIp = headers.get('x-real-ip')?.trim();
    if (realIp) return realIp;
  }
  // No trusted proxy information: every caller shares one bucket (the global cap still applies).
  return 'unknown';
}

function readTrustedHops(): number {
  const parsed = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 1;
}
