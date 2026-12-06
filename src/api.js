// API router. Everything under /api/v1 lives here.

import { getPublicConfig } from './config.js';
import {
  closeStore,
  getAdminState,
  getPublicMenu,
  openStore,
  setComponentAvailable,
  setItemAvailable,
  updateInfo
} from './db.js';
import {
  changePin,
  clearSessionCookie,
  endSession,
  getSessionInfo,
  login,
  requireAdmin,
  sessionCookie,
  setupPin
} from './auth.js';
import { checkOrigin, error, json, readJson } from './http.js';

const CLOSE_REASONS = new Set([
  'Bahan habis',
  'Istirahat',
  'Acara keluarga',
  'Lainnya'
]);

function methodNotAllowed() {
  return error('method_not_allowed', 'Metode tidak didukung.', 405);
}

function authError(result) {
  switch (result.error) {
    case 'not_configured':
      return error('not_configured', 'PIN belum diatur.', 409);
    case 'already_configured':
      return error('already_configured', 'PIN sudah diatur. Masuk dengan PIN.', 409);
    case 'invalid_pin':
      if (result.locked) {
        return error(
          'rate_limited',
          'PIN salah. Percobaan habis, coba lagi dalam 15 menit.',
          429,
          { 'Retry-After': String(result.retryAfter || 900) }
        );
      }
      return error(
        'invalid_pin',
        `PIN salah. Sisa ${result.remaining ?? 0} percobaan.`,
        401
      );
    case 'locked': {
      const minutes = Math.max(1, Math.ceil((result.retryAfter || 900) / 60));
      return error(
        'rate_limited',
        `Terlalu banyak percobaan. Coba lagi dalam ${minutes} menit.`,
        429,
        { 'Retry-After': String(result.retryAfter || 900) }
      );
    }
    case 'invalid_current_pin':
      if (result.locked) {
        return error(
          'rate_limited',
          'PIN sekarang salah. Percobaan habis, coba lagi dalam 15 menit.',
          429,
          { 'Retry-After': String(result.retryAfter || 900) }
        );
      }
      return error(
        'invalid_pin',
        `PIN sekarang salah. Sisa ${result.remaining ?? 0} percobaan.`,
        401
      );
    case 'invalid_new_pin':
      return error('invalid_pin', result.message || 'PIN baru tidak valid.', 400);
    case 'same_pin':
      return error('same_pin', 'PIN baru harus berbeda dari PIN sekarang.', 400);
    default:
      return error('auth_error', 'Gagal masuk. Coba lagi.', 400);
  }
}

async function handleAdmin(request, env, path) {
  if (request.method !== 'GET') checkOrigin(request);

  if (path === '/session' && request.method === 'GET') {
    return json(await getSessionInfo(env.DB, request));
  }

  if (path === '/setup' && request.method === 'POST') {
    const body = await readJson(request);
    const result = await setupPin(env.DB, body.pin, request);
    if (result.error) return authError(result);
    return json(
      { configured: true, authenticated: true, pinUpdatedAt: result.pinUpdatedAt },
      200,
      { 'Set-Cookie': sessionCookie(result.token, request) }
    );
  }

  if (path === '/login' && request.method === 'POST') {
    const body = await readJson(request);
    const result = await login(env.DB, body.pin, request);
    if (result.error) return authError(result);
    return json(
      { configured: true, authenticated: true, pinUpdatedAt: result.pinUpdatedAt },
      200,
      { 'Set-Cookie': sessionCookie(result.token, request) }
    );
  }

  if (path === '/logout' && request.method === 'POST') {
    await endSession(env.DB, request);
    return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie(request) });
  }

  const guard = await requireAdmin(env.DB, request);
  if (!guard.ok) {
    if (guard.reason === 'not_configured') {
      return error('not_configured', 'PIN belum diatur.', 409);
    }
    return error('unauthorized', 'Masuk dulu untuk membuka halaman kelola.', 401);
  }

  if (path === '/state' && request.method === 'GET') {
    return json(await getAdminState(env.DB, env));
  }

  if (path === '/store/open' && request.method === 'POST') {
    await openStore(env.DB, new Date().toISOString());
    return json(await getAdminState(env.DB, env));
  }

  if (path === '/store/close' && request.method === 'POST') {
    const body = await readJson(request);
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
    if (!CLOSE_REASONS.has(reason)) {
      return error('invalid_reason', 'Pilih alasan tutup.', 400);
    }

    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (note.length > 120) {
      return error('invalid_note', 'Catatan tutup maksimal 120 karakter.', 400);
    }
    if (reason === 'Lainnya' && !note) {
      return error('invalid_note', 'Alasan Lainnya perlu catatan.', 400);
    }

    const reopenEstimate =
      typeof body.reopenEstimate === 'string' ? body.reopenEstimate.trim() : '';
    if (reopenEstimate.length > 60) {
      return error('invalid_estimate', 'Perkiraan buka maksimal 60 karakter.', 400);
    }

    await closeStore(
      env.DB,
      {
        reason,
        note: note || null,
        reopenEstimate: reopenEstimate || null
      },
      new Date().toISOString()
    );
    return json(await getAdminState(env.DB, env));
  }

  if (path === '/store/info' && request.method === 'PATCH') {
    const body = await readJson(request);
    const info = typeof body.info === 'string' ? body.info.trim() : '';
    if (info.length > 80) {
      return error('invalid_info', 'Info maksimal 80 karakter.', 400);
    }
    await updateInfo(env.DB, info || null, new Date().toISOString());
    return json(await getAdminState(env.DB, env));
  }

  const componentMatch = path.match(/^\/components\/([a-z0-9-]{2,60})$/);
  if (componentMatch && request.method === 'PATCH') {
    const body = await readJson(request);
    if (typeof body.available !== 'boolean') {
      return error('invalid_available', 'Nilai stok harus true atau false.', 400);
    }
    const changed = await setComponentAvailable(
      env.DB,
      componentMatch[1],
      body.available,
      new Date().toISOString()
    );
    if (!changed) return error('not_found', 'Bahan tidak ditemukan.', 404);
    return json(await getAdminState(env.DB, env));
  }

  const itemMatch = path.match(/^\/items\/([a-z0-9-]{2,60})$/);
  if (itemMatch && request.method === 'PATCH') {
    const body = await readJson(request);
    if (typeof body.available !== 'boolean') {
      return error('invalid_available', 'Nilai stok harus true atau false.', 400);
    }
    const result = await setItemAvailable(
      env.DB,
      itemMatch[1],
      body.available,
      new Date().toISOString()
    );
    if (result === 'not_found') return error('not_found', 'Menu tidak ditemukan.', 404);
    if (result === 'has_components') {
      return error(
        'has_components',
        'Menu ini ikut stok bahan. Tandai bahannya yang habis, bukan menunya.',
        409
      );
    }
    return json(await getAdminState(env.DB, env));
  }

  if (path === '/pin' && request.method === 'POST') {
    const body = await readJson(request);
    const result = await changePin(env.DB, body.currentPin, body.newPin, request);
    if (result.error) return authError(result);
    return json(
      { configured: true, authenticated: true, pinUpdatedAt: result.pinUpdatedAt },
      200,
      { 'Set-Cookie': sessionCookie(result.token, request) }
    );
  }

  return error('not_found', 'Endpoint tidak ditemukan.', 404);
}

export async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  try {
    if (path === '/api/v1/health') {
      if (request.method !== 'GET') return methodNotAllowed();
      return json({ ok: true, time: new Date().toISOString() });
    }

    if (path === '/api/v1/menu') {
      if (request.method !== 'GET') return methodNotAllowed();
      const menu = await getPublicMenu(env.DB);
      return json({ ...menu, config: getPublicConfig(env) });
    }

    if (path === '/api/v1/admin' || path.startsWith('/api/v1/admin/')) {
      const adminPath = path.slice('/api/v1/admin'.length) || '/';
      return await handleAdmin(request, env, adminPath);
    }

    return error('not_found', 'Endpoint tidak ditemukan.', 404);
  } catch (problem) {
    if (problem && problem.status) {
      return error(problem.code || 'bad_request', problem.message, problem.status);
    }
    console.error('api_error', problem && problem.message);
    return error('internal_error', 'Ada masalah. Coba lagi.', 500);
  }
}
