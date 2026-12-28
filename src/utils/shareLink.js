/**
 * Creates short shareable wish links (`?w=<id>`) via `/api/wishes`.
 * If the API is unavailable (e.g., offline or static-only hosting), falls back
 * to a compact single-encoded URL hash (`#w2=...`) with raw image bytes so the
 * fallback link is much shorter than the legacy double-base64 `#wish=...` format.
 */

function bytesToBase64Url(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function dataUrlToBytes(dataUrl) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1];
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

function bytesToDataUrl(mime, bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

/**
 * Downscales the cropped portrait into a compact transparent WebP/PNG data URL.
 */
function createCompactShareImage(photo, crop) {
  const w = 200;
  const h = 250;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(photo, ...crop, 0, 0, w, h);
  const webp = c.toDataURL('image/webp', 0.58);
  if (webp.startsWith('data:image/webp')) return webp;
  return c.toDataURL('image/png');
}

function buildPayload({ photo, crop, fx, fy, name, message, shape }) {
  return {
    p: createCompactShareImage(photo, crop),
    n: (name || 'Friend').trim(),
    m: (message || 'every flower led me to you').trim(),
    s: shape || 'heart',
    fx: Number(fx.toFixed(3)),
    fy: Number(fy.toFixed(3)),
  };
}

function normalizeWish(data) {
  if (!data || !data.p) return null;
  return {
    imageDataUrl: data.p,
    name: data.n || 'Friend',
    message: data.m || 'every flower led me to you',
    shape: data.s || 'heart',
    fx: typeof data.fx === 'number' ? data.fx : 0.5,
    fy: typeof data.fy === 'number' ? data.fy : 0.35,
  };
}

function encodeCompactHash(payload) {
  const parsed = dataUrlToBytes(payload.p);
  if (!parsed) {
    const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
    return `#wish=${bytesToBase64Url(jsonBytes)}`;
  }

  const metaBytes = new TextEncoder().encode(
    JSON.stringify({
      t: parsed.mime === 'image/webp' ? 'w' : 'p',
      n: payload.n,
      m: payload.m,
      s: payload.s,
      fx: payload.fx,
      fy: payload.fy,
    })
  );

  // Format: [2-byte big-endian meta length][UTF-8 meta JSON][raw image bytes]
  const combined = new Uint8Array(2 + metaBytes.length + parsed.bytes.length);
  combined[0] = (metaBytes.length >> 8) & 0xff;
  combined[1] = metaBytes.length & 0xff;
  combined.set(metaBytes, 2);
  combined.set(parsed.bytes, 2 + metaBytes.length);
  return `#w2=${bytesToBase64Url(combined)}`;
}

export function buildWishShareUrl(opts) {
  const payload = buildPayload(opts);
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}${encodeCompactHash(payload)}`;
}

/**
 * Generates a short share URL (`?w=<id>`) via the backend API.
 * Falls back to the compact `#w2=` hash URL if the backend is unavailable.
 */
export async function createWishShareUrl(opts) {
  const payload = buildPayload(opts);
  const base = `${window.location.origin}${window.location.pathname}`;

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch('/api/wishes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.id) {
        return { url: `${base}?w=${encodeURIComponent(data.id)}`, isShort: true };
      }
    }
  } catch {
    // Fall through to compact hash URL
  } finally {
    window.clearTimeout(timer);
  }

  return { url: `${base}${encodeCompactHash(payload)}`, isShort: false };
}

export function getShortWishIdFromUrl() {
  try {
    const id = new URLSearchParams(window.location.search).get('w');
    if (id && /^[A-Za-z0-9_-]{4,16}$/.test(id)) return id;
    return null;
  } catch {
    return null;
  }
}

export async function fetchWishById(id) {
  const res = await fetch(`/api/wishes/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(res.status === 404 ? 'Wish link not found or expired.' : 'Could not load wish.');
  }
  const data = await res.json();
  return normalizeWish(data);
}

export function parseWishFromUrl() {
  try {
    const hash = window.location.hash || '';

    // New compact single-base64 format (#w2=...)
    const compactMatch = hash.match(/#w2=([A-Za-z0-9\-_]+)/);
    if (compactMatch) {
      const combined = base64UrlToBytes(compactMatch[1]);
      if (combined.length < 3) return null;
      const metaLen = (combined[0] << 8) | combined[1];
      if (2 + metaLen >= combined.length) return null;
      const metaJson = new TextDecoder().decode(combined.subarray(2, 2 + metaLen));
      const meta = JSON.parse(metaJson);
      const mime = meta.t === 'w' ? 'image/webp' : 'image/png';
      const imageDataUrl = bytesToDataUrl(mime, combined.subarray(2 + metaLen));
      return normalizeWish({ ...meta, p: imageDataUrl });
    }

    // Legacy double-base64 format (#wish=...)
    const match = hash.match(/#wish=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const json = new TextDecoder().decode(base64UrlToBytes(match[1]));
    return normalizeWish(JSON.parse(json));
  } catch {
    return null;
  }
}
