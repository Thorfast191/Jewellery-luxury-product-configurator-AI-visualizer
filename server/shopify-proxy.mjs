import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verifies a Shopify app proxy request signature.
 *
 * Algorithm (per Shopify's documented app-proxy verification, confirmed
 * against https://shopify.dev/docs/apps/build/online-store/app-proxies/authenticate-app-proxies
 * on 2026-08-23 — re-check that page if this ever starts rejecting
 * legitimate requests, since Shopify does add new query params over time):
 *   1. Drop the `signature` param.
 *   2. For every remaining param, render `key=value`, joining multiple
 *      values for the same key with a comma.
 *   3. Sort those `key=value` strings lexicographically and concatenate
 *      them with NO delimiter between pairs (this differs from OAuth/query
 *      HMAC verification, which does use `&` — easy to get wrong).
 *   4. HMAC-SHA256 that string with the app's client secret, hex-encoded.
 *   5. Compare to the `signature` param using a constant-time comparison.
 */
export function verifyAppProxySignature(searchParams, secret) {
  const signature = searchParams.get('signature');
  if (!signature) return false;

  const grouped = new Map();
  for (const [key, value] of searchParams.entries()) {
    if (key === 'signature') continue;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(value);
  }

  const sortedPairs = [...grouped.entries()]
    .map(([key, values]) => `${key}=${values.join(',')}`)
    .sort();

  const message = sortedPairs.join('');
  const digest = createHmac('sha256', secret).update(message).digest('hex');

  const digestBuffer = Buffer.from(digest, 'utf8');
  const signatureBuffer = Buffer.from(signature, 'utf8');
  if (digestBuffer.length !== signatureBuffer.length) return false;
  return timingSafeEqual(digestBuffer, signatureBuffer);
}
