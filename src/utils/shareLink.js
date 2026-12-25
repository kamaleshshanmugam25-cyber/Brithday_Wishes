/**
 * Encodes & decodes a self-contained wish gift inside the URL hash (#wish=...)
 * so share links work permanently on Vercel with zero database required.
 */

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64url) {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Downscales the cropped portrait into a compact transparent WebP/PNG data URL
 * so the shareable URL stays manageable across WhatsApp, Chrome, and Safari.
 */
function createCompactShareImage(photo, crop) {
  const w = 240;
  const h = 300;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(photo, ...crop, 0, 0, w, h);
  const webp = c.toDataURL('image/webp', 0.62);
  if (webp.startsWith('data:image/webp')) return webp;
  return c.toDataURL('image/png');
}

export function buildWishShareUrl({ photo, crop, fx, fy, name, message, shape }) {
  const payload = {
    p: createCompactShareImage(photo, crop),
    n: (name || 'Friend').trim(),
    m: (message || 'every flower led me to you').trim(),
    s: shape || 'heart',
    fx: Number(fx.toFixed(3)),
    fy: Number(fy.toFixed(3)),
  };
  const encoded = toBase64Url(JSON.stringify(payload));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#wish=${encoded}`;
}

export function parseWishFromUrl() {
  try {
    const hash = window.location.hash || '';
    const match = hash.match(/#wish=([A-Za-z0-9\-_]+)/);
    if (!match) return null;
    const json = fromBase64Url(match[1]);
    const data = JSON.parse(json);
    if (!data || !data.p) return null;
    return {
      imageDataUrl: data.p,
      name: data.n || 'Friend',
      message: data.m || 'every flower led me to you',
      shape: data.s || 'heart',
      fx: typeof data.fx === 'number' ? data.fx : 0.5,
      fy: typeof data.fy === 'number' ? data.fy : 0.35,
    };
  } catch {
    return null;
  }
}
