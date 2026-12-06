// PIN hashing, session cookies, and login rate limiting.
// One shared operator PIN; no usernames or roles.

import { getSettings } from './db.js';

const COOKIE_NAME = 'pb_admin';
const SESSION_SECONDS = 7 * 24 * 60 * 60;
const PBKDF2_ITERATIONS = 100_000;
const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000;
const SETTING_KEYS = [
  'pin_hash',
  'pin_salt',
  'pin_iterations',
  'pin_updated_at',
  'session_secret'
];

const encoder = new TextEncoder();

function bytesToB64url(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let index = 0; index < view.length; index += 1) {
    binary += String.fromCharCode(view[index]);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function b64urlToBytes(value) {
  const normalized = String(value).replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function randomToken(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToB64url(bytes);
}

function timingSafeEqualB64(left, right) {
  try {
    const a = b64urlToBytes(left);
    const b = b64urlToBytes(right);
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let index = 0; index < a.length; index += 1) {
      diff |= a[index] ^ b[index];
    }
    return diff === 0;
  } catch {
    return false;
  }
}

async function hashPin(pin, salt, iterations) {
  const material = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt: b64urlToBytes(salt),
      iterations
    },
    material,
    256
  );
  return bytesToB64url(bits);
}

async function signSession(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw',
    b64urlToBytes(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data));
  return bytesToB64url(signature);
}

export function isTrivialPin(pin) {
  if (!/^\d{6}$/.test(pin)) return true;
  if (/^(\d)\1{5}$/.test(pin)) return true;
  const digits = [...pin].map(Number);
  const ascending = digits.every(
    (digit, index) => index === 0 || digit === digits[index - 1] + 1
  );
  const descending = digits.every(
    (digit, index) => index === 0 || digit === digits[index - 1] - 1
  );
  return ascending || descending;
}

export function validatePin(pin) {
  if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) {
    return 'PIN harus 6 digit.';
  }
  if (isTrivialPin(pin)) {
    return 'PIN terlalu mudah. Hindari angka berulang atau berurutan.';
  }
  return null;
}

export function getClientIp(request) {
  // Cloudflare overwrites CF-Connecting-IP at the edge. On any other runtime
  // the header is caller-controlled, so ignore it and use one shared bucket.
  const cfIp = request.cf ? request.headers.get('CF-Connecting-IP') : null;
  return cfIp || 'local';
}

function readCookie(request) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;
    const name = trimmed.slice(0, separator);
    if (name === COOKIE_NAME) return trimmed.slice(separator + 1);
  }
  return null;
}

function cookieAttributes(request) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `Path=/api/v1/admin; HttpOnly; SameSite=Lax${secure}`;
}

export function sessionCookie(token, request) {
  return `${COOKIE_NAME}=${token}; ${cookieAttributes(request)}; Max-Age=${SESSION_SECONDS}`;
}

export function clearSessionCookie(request) {
  return `${COOKIE_NAME}=; ${cookieAttributes(request)}; Max-Age=0`;
}

async function createSessionToken(secret) {
  const issued = Math.floor(Date.now() / 1000);
  const signature = await signSession(secret, `v1.${issued}`);
  return `v1.${issued}.${signature}`;
}

async function verifySessionToken(token, secret) {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const issued = Number(parts[1]);
  if (!Number.isInteger(issued)) return false;
  const age = Math.floor(Date.now() / 1000) - issued;
  if (age < -60 || age > SESSION_SECONDS) return false;
  const expected = await signSession(secret, `v1.${issued}`);
  return timingSafeEqualB64(parts[2], expected);
}

async function getAuthSettings(db) {
  const values = await getSettings(db, SETTING_KEYS);
  return {
    configured: Boolean(values.pin_hash),
    complete: Boolean(
      values.pin_hash &&
        values.pin_salt &&
        values.pin_iterations &&
        values.session_secret
    ),
    pinHash: values.pin_hash || null,
    salt: values.pin_salt || null,
    iterations: Number(values.pin_iterations) || 0,
    pinUpdatedAt: values.pin_updated_at || null,
    secret: values.session_secret || null
  };
}

export async function getSessionInfo(db, request) {
  const settings = await getAuthSettings(db);
  if (!settings.configured) {
    return { configured: false, authenticated: false, pinUpdatedAt: null };
  }
  const token = readCookie(request);
  const authenticated =
    settings.complete && (await verifySessionToken(token, settings.secret));
  return {
    configured: true,
    authenticated,
    pinUpdatedAt: settings.pinUpdatedAt
  };
}

export async function setupPin(db, pin, request) {
  const problem = validatePin(pin);
  if (problem) return { error: 'invalid_pin', message: problem };

  const current = await getAuthSettings(db);
  if (current.configured) return { error: 'already_configured' };

  const salt = randomToken(16);
  const hash = await hashPin(pin, salt, PBKDF2_ITERATIONS);
  const secret = randomToken(32);
  const now = new Date().toISOString();

  // The conditional inserts make setup atomic against two first visitors.
  const results = await db.batch([
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES ('pin_hash', ?, ?)
       ON CONFLICT(key) DO NOTHING`
    ).bind(hash, now),
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       SELECT 'pin_salt', ?, ?
       WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'pin_hash' AND value = ?)`
    ).bind(salt, now, hash),
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       SELECT 'pin_iterations', ?, ?
       WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'pin_hash' AND value = ?)`
    ).bind(String(PBKDF2_ITERATIONS), now, hash),
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       SELECT 'pin_updated_at', ?, ?
       WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'pin_hash' AND value = ?)`
    ).bind(now, now, hash),
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       SELECT 'session_secret', ?, ?
       WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'pin_hash' AND value = ?)`
    ).bind(secret, now, hash)
  ]);

  if (results[0]?.meta?.changes === 0) {
    return { error: 'already_configured' };
  }

  return {
    token: await createSessionToken(secret),
    pinUpdatedAt: now
  };
}

async function lockLoginAttempts(db, ip) {
  const until = new Date(Date.now() + WINDOW_MS).toISOString();
  await db.prepare('UPDATE login_attempts SET locked_until = ? WHERE ip = ?')
    .bind(until, ip)
    .run();
}

// Consume one attempt for this IP before the PIN is checked. The counter is
// updated by a single UPSERT, so concurrent requests cannot read the same value
// and overwrite each other. The window and any expired lock reset inside the
// same statement, and the batch keeps the read consistent with the write.
async function consumeLoginAttempt(db, ip) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const windowStart = new Date(now - WINDOW_MS).toISOString();
  const pruneBefore = new Date(now - 24 * 60 * 60 * 1000).toISOString();

  const [, selected] = await db.batch([
    db.prepare(
      `INSERT INTO login_attempts (ip, count, first_attempt_at, locked_until)
       VALUES (?1, 1, ?2, NULL)
       ON CONFLICT(ip) DO UPDATE SET
         count = CASE
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until > ?2
             THEN login_attempts.count
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until <= ?2
             THEN 1
           WHEN login_attempts.first_attempt_at <= ?3
             THEN 1
           ELSE login_attempts.count + 1
         END,
         first_attempt_at = CASE
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until > ?2
             THEN login_attempts.first_attempt_at
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until <= ?2
             THEN ?2
           WHEN login_attempts.first_attempt_at <= ?3
             THEN ?2
           ELSE login_attempts.first_attempt_at
         END,
         locked_until = CASE
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until > ?2
             THEN login_attempts.locked_until
           WHEN login_attempts.locked_until IS NOT NULL AND login_attempts.locked_until <= ?2
             THEN NULL
           WHEN login_attempts.first_attempt_at <= ?3
             THEN NULL
           ELSE login_attempts.locked_until
         END`
    ).bind(ip, nowIso, windowStart),
    db.prepare(
      'SELECT count, locked_until FROM login_attempts WHERE ip = ?'
    ).bind(ip),
    db.prepare('DELETE FROM login_attempts WHERE first_attempt_at < ?').bind(pruneBefore)
  ]);

  const row = selected?.results?.[0];
  const count = Number(row?.count) || 0;
  const until = row?.locked_until ? Date.parse(row.locked_until) : NaN;
  const locked = Number.isFinite(until) && until > now;

  return {
    count,
    locked,
    retryAfter: locked ? Math.max(1, Math.ceil((until - now) / 1000)) : 0
  };
}

export async function login(db, pin, request) {
  const ip = getClientIp(request);
  const settings = await getAuthSettings(db);
  if (!settings.complete) return { error: 'not_configured' };

  const attempt = await consumeLoginAttempt(db, ip);
  if (attempt.locked) {
    return { error: 'locked', retryAfter: attempt.retryAfter };
  }
  if (attempt.count > MAX_FAILURES) {
    await lockLoginAttempts(db, ip);
    return { error: 'locked', retryAfter: Math.ceil(WINDOW_MS / 1000) };
  }

  let valid = false;
  if (typeof pin === 'string' && /^\d{6}$/.test(pin)) {
    const hash = await hashPin(pin, settings.salt, settings.iterations);
    valid = timingSafeEqualB64(hash, settings.pinHash);
  }

  if (!valid) {
    const locked = attempt.count >= MAX_FAILURES;
    if (locked) await lockLoginAttempts(db, ip);
    return {
      error: 'invalid_pin',
      remaining: Math.max(0, MAX_FAILURES - attempt.count),
      locked,
      retryAfter: locked ? Math.ceil(WINDOW_MS / 1000) : 0
    };
  }

  await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  return {
    token: await createSessionToken(settings.secret),
    pinUpdatedAt: settings.pinUpdatedAt
  };
}

async function invalidCurrentPin(db, bucket, attempt) {
  const locked = attempt.count >= MAX_FAILURES;
  if (locked) await lockLoginAttempts(db, bucket);
  return {
    error: 'invalid_current_pin',
    remaining: Math.max(0, MAX_FAILURES - attempt.count),
    locked,
    retryAfter: locked ? Math.ceil(WINDOW_MS / 1000) : 0
  };
}

export async function changePin(db, currentPin, newPin, request) {
  const settings = await getAuthSettings(db);
  if (!settings.complete) return { error: 'not_configured' };

  // A stolen session must not become a free oracle for the current PIN.
  // Use a separate bucket so this cannot consume the login budget.
  const bucket = `pin:${getClientIp(request)}`;
  const attempt = await consumeLoginAttempt(db, bucket);
  if (attempt.locked) {
    return { error: 'locked', retryAfter: attempt.retryAfter };
  }
  if (attempt.count > MAX_FAILURES) {
    await lockLoginAttempts(db, bucket);
    return { error: 'locked', retryAfter: Math.ceil(WINDOW_MS / 1000) };
  }

  if (typeof currentPin !== 'string' || !/^\d{6}$/.test(currentPin)) {
    return invalidCurrentPin(db, bucket, attempt);
  }
  const currentHash = await hashPin(currentPin, settings.salt, settings.iterations);
  if (!timingSafeEqualB64(currentHash, settings.pinHash)) {
    return invalidCurrentPin(db, bucket, attempt);
  }

  // The current PIN was correct, so the failure budget resets even if the
  // new PIN is rejected by validation below.
  await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(bucket).run();

  const problem = validatePin(newPin);
  if (problem) return { error: 'invalid_new_pin', message: problem };
  if (newPin === currentPin) return { error: 'same_pin' };

  const salt = randomToken(16);
  const hash = await hashPin(newPin, salt, PBKDF2_ITERATIONS);
  const secret = randomToken(32);
  const now = new Date().toISOString();

  const upsert = (key, value) =>
    db.prepare(
      `INSERT INTO settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).bind(key, value, now);

  await db.batch([
    upsert('pin_hash', hash),
    upsert('pin_salt', salt),
    upsert('pin_iterations', String(PBKDF2_ITERATIONS)),
    upsert('pin_updated_at', now),
    upsert('session_secret', secret)
  ]);

  return {
    token: await createSessionToken(secret),
    pinUpdatedAt: now
  };
}

// Logging out revokes every existing session. This is a single shared PIN, so
// dropping all devices is acceptable and matches what "keluar" should mean.
export async function endSession(db, request) {
  const settings = await getAuthSettings(db);
  if (!settings.complete) return;

  const token = readCookie(request);
  if (!(await verifySessionToken(token, settings.secret))) return;

  await db.prepare(
    `UPDATE settings SET value = ?, updated_at = ? WHERE key = 'session_secret'`
  )
    .bind(randomToken(32), new Date().toISOString())
    .run();
}

export async function requireAdmin(db, request) {
  const settings = await getAuthSettings(db);
  if (!settings.configured) return { ok: false, reason: 'not_configured' };
  if (!settings.complete) return { ok: false, reason: 'unauthorized' };
  const token = readCookie(request);
  const ok = await verifySessionToken(token, settings.secret);
  return ok ? { ok: true } : { ok: false, reason: 'unauthorized' };
}
