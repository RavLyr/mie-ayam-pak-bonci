// API router. Everything under /api/v1 lives here.

import { getPublicConfig, isValidWaNumber, normalizeWaNumber } from './config.js';
import {
  closeStore,
  createComponent,
  createItem,
  getAdminState,
  getContactSettings,
  getEditorState,
  getItemRow,
  getMediaSettings,
  getPublicMenu,
  listAllComponents,
  openStore,
  removeItem,
  saveContactSettings,
  saveSetting,
  setComponentAvailable,
  setItemActive,
  setItemAvailable,
  setItemImageUrl,
  setItemLinks,
  updateInfo,
  updateItem,
  validateItemContent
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
import { checkOrigin, error, httpError, json, readJson } from './http.js';
import { holdDateForManualClose } from './schedule.js';
import {
  MAX_IMAGE_BYTES,
  deleteMedia,
  putMedia,
  validateImageBytes
} from './media.js';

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
    const now = new Date();
    await openStore(env.DB, now.toISOString());
    // An explicit open clears any hold left by an earlier manual close.
    await saveSetting(env.DB, 'auto_hold_date', '', now.toISOString());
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

    const now = new Date();
    await closeStore(
      env.DB,
      {
        reason,
        note: note || null,
        reopenEstimate: reopenEstimate || null
      },
      now.toISOString()
    );
    // Closing before 10.00 holds that day's automatic open (ADR-0015).
    await saveSetting(
      env.DB,
      'auto_hold_date',
      holdDateForManualClose(now) || '',
      now.toISOString()
    );
    return json(await getAdminState(env.DB, env));
  }

  // Auto hours toggle (ADR-0015). On by default; the cron does nothing while
  // this is off, and the operator keeps full manual control either way.
  if (path === '/store/schedule' && request.method === 'PATCH') {
    const body = await readJson(request);
    if (typeof body.auto !== 'boolean') {
      return error('invalid_auto', 'Nilai jam otomatis harus true atau false.', 400);
    }
    const now = new Date().toISOString();
    await saveSetting(env.DB, 'auto_hours', body.auto ? '1' : '0', now);
    if (body.auto) {
      await saveSetting(env.DB, 'auto_hold_date', '', now);
    }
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

  // Contact details are edited here instead of deployment config so the
  // operator can fix the address or number from a phone (ADR-0011).
  if (path === '/store/contact' && request.method === 'PATCH') {
    const body = await readJson(request);
    const stallAddress =
      typeof body.stallAddress === 'string'
        ? body.stallAddress.replace(/\s+/g, ' ').trim()
        : '';
    const waInput = typeof body.waNumber === 'string' ? body.waNumber.trim() : '';

    if (stallAddress.length > 160) {
      return error('invalid_address', 'Alamat maksimal 160 karakter.', 400);
    }
    if (waInput && !isValidWaNumber(waInput)) {
      return error(
        'invalid_wa',
        'Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.',
        400
      );
    }

    await saveContactSettings(
      env.DB,
      { stallAddress, waNumber: normalizeWaNumber(waInput) },
      new Date().toISOString()
    );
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

  // --- Menu editor (ADR-0010) ------------------------------------------
  // The editor edits item content and images. Component links are edited
  // here too, but only against components that already exist; defining
  // new components stays a menu.json + sync job.

  if (path === '/editor' && request.method === 'GET') {
    return json(await getEditorState(env.DB, env));
  }

  const editorLinksMatch = path.match(/^\/editor\/items\/([a-z0-9-]{2,60})\/links$/);
  if (editorLinksMatch && request.method === 'PUT') {
    const body = await readJson(request);
    if (!Array.isArray(body.links)) {
      return error('invalid_links', 'Daftar bahan tidak valid.', 400);
    }
    const known = new Set(
      (await listAllComponents(env.DB)).map((c) => c.id)
    );
    const seen = new Set();
    const links = [];
    for (const link of body.links) {
      if (!link || typeof link.id !== 'string' || !known.has(link.id)) {
        return error('invalid_links', 'Bahan tidak dikenal.', 400);
      }
      if (seen.has(link.id)) {
        return error('invalid_links', 'Bahan yang sama dipilih dua kali.', 400);
      }
      seen.add(link.id);
      links.push({ id: link.id, optional: link.optional === true });
    }
    if (links.some((l) => l.optional && l.id !== 'sayur')) {
      return error('invalid_links', 'Hanya sayur yang boleh opsional.', 400);
    }
    const item = await getItemRow(env.DB, editorLinksMatch[1]);
    if (!item) return error('not_found', 'Menu tidak ditemukan.', 404);
    await setItemLinks(env.DB, editorLinksMatch[1], links, new Date().toISOString());
    return json(await getEditorState(env.DB, env));
  }

  if (path === '/editor/items' && request.method === 'POST') {
    const body = await readJson(request);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    if (!/^[a-z0-9-]{2,60}$/.test(id)) {
      return error('invalid_id', 'Nama menu pendek belum benar. Pakai huruf kecil dan tanda hubung.', 400);
    }
    const checked = validateItemContent(body);
    if (checked.error) return error('invalid_item', checked.error, 400);
    const result = await createItem(
      env.DB, id, body.isAddon === true, checked.value,
      new Date().toISOString()
    );
    if (result === 'exists') {
      return error('exists', 'Menu dengan nama itu sudah ada.', 409);
    }
    return json(await getEditorState(env.DB, env));
  }

  const editorItemMatch = path.match(/^\/editor\/items\/([a-z0-9-]{2,60})$/);
  if (editorItemMatch && request.method === 'PATCH') {
    const body = await readJson(request);
    const checked = validateItemContent(body);
    if (checked.error) return error('invalid_item', checked.error, 400);
    const result = await updateItem(
      env.DB, editorItemMatch[1], checked.value, new Date().toISOString()
    );
    if (result === 'not_found') return error('not_found', 'Menu tidak ditemukan.', 404);
    return json(await getEditorState(env.DB, env));
  }
  if (editorItemMatch && request.method === 'DELETE') {
    const item = await getItemRow(env.DB, editorItemMatch[1]);
    if (!item) return error('not_found', 'Menu tidak ditemukan.', 404);
    // Clean up the R2 object too when the image lives there.
    if (item.image_url && item.image_url.startsWith('/media/')) {
      await deleteMedia(env, item.image_url.slice('/media/'.length));
    }
    await removeItem(env.DB, editorItemMatch[1], new Date().toISOString());
    return json(await getEditorState(env.DB, env));
  }

  const editorActiveMatch = path.match(/^\/editor\/items\/([a-z0-9-]{2,60})\/active$/);
  if (editorActiveMatch && request.method === 'PATCH') {
    const body = await readJson(request);
    if (typeof body.active !== 'boolean') {
      return error('invalid_active', 'Nilai tampil harus true atau false.', 400);
    }
    const result = await setItemActive(
      env.DB, editorActiveMatch[1], body.active, new Date().toISOString()
    );
    if (result === 'not_found') return error('not_found', 'Menu tidak ditemukan.', 404);
    return json(await getEditorState(env.DB, env));
  }

  if (path === '/editor/components' && request.method === 'POST') {
    const body = await readJson(request);
    const id = typeof body.id === 'string' ? body.id.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!/^[a-z0-9-]{2,40}$/.test(id) || name.length < 1 || name.length > 40) {
      return error('invalid_component', 'Bahan baru belum benar.', 400);
    }
    const result = await createComponent(
      env.DB, id, name, Number.isInteger(body.sortOrder) ? body.sortOrder : 99,
      new Date().toISOString()
    );
    if (result === 'exists') {
      return error('exists', 'Bahan dengan nama itu sudah ada.', 409);
    }
    return json(await getEditorState(env.DB, env));
  }

  const uploadMatch = path.match(/^\/editor\/items\/([a-z0-9-]{2,60})\/image$/);
  if (uploadMatch && request.method === 'POST') {
    const itemId = uploadMatch[1];
    const item = await getItemRow(env.DB, itemId);
    if (!item) return error('not_found', 'Menu tidak ditemukan.', 404);

    const declared = Number(request.headers.get('Content-Length') || 0);
    if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES + 65536) {
      return error('payload_too_large', 'Gambar terlalu besar. Maksimal 2 MB.', 413);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    const checked = validateImageBytes(bytes);
    if (checked.error) return error('invalid_image', checked.error, 400);

    const version = Date.now().toString(36);
    const key = `menu/${itemId}-${version}.${checked.ext}`;
    await putMedia(env, key, bytes, checked.contentType);
    const imageUrl = `/media/${key}`;
    const updated = await setItemImageUrl(
      env.DB, itemId, imageUrl, new Date().toISOString()
    );
    if (updated !== 'ok') {
      await deleteMedia(env, key);
      return error('not_found', 'Menu tidak ditemukan.', 404);
    }
    // Best-effort cleanup of the previous R2 object.
    if (item.image_url && item.image_url.startsWith('/media/') && item.image_url !== imageUrl) {
      await deleteMedia(env, item.image_url.slice('/media/'.length)).catch(() => {});
    }
    return json(await getEditorState(env.DB, env));
  }

  const slotMatch = path.match(/^\/editor\/(hero|qris|logo)$/);
  if (slotMatch && request.method === 'POST') {
    const slot = slotMatch[1];
    const declared = Number(request.headers.get('Content-Length') || 0);
    if (Number.isFinite(declared) && declared > MAX_IMAGE_BYTES + 65536) {
      return error('payload_too_large', 'Gambar terlalu besar. Maksimal 2 MB.', 413);
    }
    const bytes = new Uint8Array(await request.arrayBuffer());
    const checked = validateImageBytes(bytes);
    if (checked.error) return error('invalid_image', checked.error, 400);

    const previous = await getMediaSettings(env.DB);
    const version = Date.now().toString(36);
    const key = `${slot}-${version}.${checked.ext}`;
    await putMedia(env, key, bytes, checked.contentType);
    await saveSetting(
      env.DB,
      `${slot}_url`,
      `/media/${key}`,
      new Date().toISOString()
    );

    const oldUrl =
      slot === 'hero' ? previous.heroUrl : slot === 'qris' ? previous.qrisUrl : previous.logoUrl;
    if (oldUrl && oldUrl.startsWith('/media/') && oldUrl !== `/media/${key}`) {
      await deleteMedia(env, oldUrl.slice('/media/'.length)).catch(() => {});
    }
    return json(await getEditorState(env.DB, env));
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
      const [menu, contact, media] = await Promise.all([
        getPublicMenu(env.DB),
        getContactSettings(env.DB),
        getMediaSettings(env.DB)
      ]);
      return json({ ...menu, config: getPublicConfig(env, contact, media) });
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
