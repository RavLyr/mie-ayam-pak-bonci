// JSON responses, body parsing, origin checks, and security headers.

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff'
};

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

export function error(code, message, status = 400, extraHeaders = {}) {
  return json({ error: { code, message } }, status, extraHeaders);
}

export function httpError(status, code, message) {
  const problem = new Error(message);
  problem.status = status;
  problem.code = code;
  return problem;
}

export async function readJson(request, maxBytes = 8192) {
  const type = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!type.startsWith('application/json')) {
    throw httpError(415, 'unsupported_media_type', 'Kirim permintaan sebagai JSON.');
  }

  const declared = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw httpError(413, 'payload_too_large', 'Permintaan terlalu besar.');
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw httpError(413, 'payload_too_large', 'Permintaan terlalu besar.');
  }
  if (!text.trim()) {
    throw httpError(400, 'invalid_json', 'Isi permintaan kosong.');
  }

  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw httpError(400, 'invalid_json', 'Format JSON tidak valid.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw httpError(400, 'invalid_json', 'Isi permintaan harus berupa objek.');
  }
  return value;
}

export function checkOrigin(request) {
  // Browsers send Origin on every same-origin POST/PATCH. Requiring it keeps
  // non-browser callers from skipping the check by omitting the header.
  const origin = request.headers.get('Origin');
  const expected = new URL(request.url).origin;
  if (!origin || origin !== expected) {
    throw httpError(403, 'forbidden_origin', 'Permintaan bukan dari halaman ini.');
  }
}

export function applySecurityHeaders(response, url) {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  if (url.protocol === 'https:') {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  const contentType = headers.get('Content-Type') || '';
  if (contentType.includes('text/html')) {
    headers.set(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'none'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        "form-action 'self'",
        "img-src 'self' data: blob:",
        "style-src 'self'",
        "script-src 'self'",
        "font-src 'self'",
        "connect-src 'self'"
      ].join('; ')
    );
    headers.set('Cache-Control', 'no-cache');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
