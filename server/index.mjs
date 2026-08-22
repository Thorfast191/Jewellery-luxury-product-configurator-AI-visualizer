import { createServer } from 'node:http';
import { verifyAppProxySignature } from './shopify-proxy.mjs';
import { compositeTryOn } from './compositing/index.mjs';

/**
 * Facet Module 2 backend.
 *
 * Mounts at the root — Shopify's app proxy is configured (see
 * shopify.app.toml [app_proxy]) with prefix "apps" and subpath "facet", so a
 * storefront request to https://{shop}/apps/facet/tryon arrives here as
 * POST /tryon, with shop/timestamp/signature/etc. appended as query params
 * by Shopify's edge. No npm dependencies — Node's built-in http, crypto and
 * fetch/FormData cover everything this needs.
 */

const PORT = Number(process.env.PORT || 8787);
const SHARED_SECRET = process.env.SHOPIFY_API_SECRET;
const SKIP_SIGNATURE = process.env.FACET_SKIP_SIGNATURE_VERIFICATION === '1';
const ALLOWED_SHOPS = (process.env.FACET_ALLOWED_SHOPS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const MAX_BODY_BYTES = 11 * 1024 * 1024; // ~8MB photo, base64-encoded, plus headroom
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const rateLimitLog = new Map();

if (!SHARED_SECRET && !SKIP_SIGNATURE) {
  console.warn(
    '[facet] SHOPIFY_API_SECRET is not set — every request will be rejected. ' +
    'Set it to your app\'s client secret, or set FACET_SKIP_SIGNATURE_VERIFICATION=1 for local testing only.'
  );
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

function checkRateLimit(key) {
  const now = Date.now();
  const timestamps = (rateLimitLog.get(key) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX) {
    rateLimitLog.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateLimitLog.set(key, timestamps);
  return true;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch (err) {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handleTryon(req, res, url) {
  const shop = url.searchParams.get('shop') || 'unknown-shop';

  if (!SKIP_SIGNATURE) {
    if (!SHARED_SECRET) return sendJson(res, 500, { ok: false, error: 'Server misconfigured' });
    if (!verifyAppProxySignature(url.searchParams, SHARED_SECRET)) {
      return sendJson(res, 401, { ok: false, error: 'Invalid signature' });
    }
    if (ALLOWED_SHOPS.length && !ALLOWED_SHOPS.includes(shop)) {
      return sendJson(res, 403, { ok: false, error: 'Shop not allowed' });
    }
  }

  const clientIp = req.socket.remoteAddress || 'unknown-ip';
  if (!checkRateLimit(`${shop}:${clientIp}`)) {
    return sendJson(res, 429, { ok: false, error: 'Too many try-on requests — please wait a few minutes and try again.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, err.statusCode || 400, { ok: false, error: err.message });
  }

  const photoDataUrl = body.photo && body.photo.dataUrl;
  if (typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:image/')) {
    return sendJson(res, 400, { ok: false, error: 'A photo is required.' });
  }

  try {
    const result = await compositeTryOn({
      photoDataUrl,
      selection: body.selection || {},
      photoType: body.photoType,
      anchorHint: body.anchorHint || '',
      productId: body.productId,
      shop
    });
    return sendJson(res, 200, { ok: true, image: result.dataUrl, provider: result.provider });
  } catch (err) {
    console.error('[facet] compositing failed', err);
    return sendJson(res, 502, { ok: false, error: 'Could not generate a preview right now. Please try again shortly.' });
  }
}

const server = createServer(async (req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === 'POST' && url.pathname === '/tryon') {
    return handleTryon(req, res, url);
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, () => {
  console.log(`[facet] try-on backend listening on http://localhost:${PORT}`);
  if (SKIP_SIGNATURE) console.warn('[facet] FACET_SKIP_SIGNATURE_VERIFICATION=1 — do not run this in production.');
});
