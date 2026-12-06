// Operator dashboard: PIN auth, open/close, info, component stock, item stock.
// Every write is serialized so two quick switches cannot overwrite each other.

import {
  actorLabel,
  clear,
  el,
  fetchJson,
  setBusy,
  timeAgo,
  toast
} from './util.js';

const $ = (id) => document.getElementById(id);

let state = null;
let authMode = 'login';
let authBusy = false;
let qrisOk = null;
let mutationQueue = Promise.resolve();
let pendingPin = null;

init();

function init() {
  wireEvents();
  detectQris();
  start();
}

async function start() {
  try {
    const session = await fetchJson('/api/v1/admin/session');
    if (!session.configured) {
      showAuth('setup');
      return;
    }
    if (!session.authenticated) {
      showAuth('login');
      return;
    }
    await loadState();
  } catch {
    showAuth('login', 'Tidak tersambung. Periksa koneksi lalu coba lagi.');
  }
}

function wireEvents() {
  $('auth-form')?.addEventListener('submit', onAuthSubmit);
  $('logout')?.addEventListener('click', logout);

  $('toggle-store')?.addEventListener('click', () => {
    if (!state) return;
    if (state.store.isOpen) openCloseDialog();
    else $('open-dialog')?.showModal();
  });
  $('edit-close')?.addEventListener('click', openCloseDialog);

  $('open-confirm')?.addEventListener('click', confirmOpen);
  $('open-cancel')?.addEventListener('click', () => $('open-dialog')?.close());
  $('close-form')?.addEventListener('submit', confirmClose);
  $('close-cancel')?.addEventListener('click', () => $('close-dialog')?.close());
  $('pin-confirm')?.addEventListener('click', confirmPinChange);
  $('pin-cancel')?.addEventListener('click', () => $('pin-dialog')?.close());
  $('pin-dialog')?.addEventListener('close', () => {
    pendingPin = null;
  });

  $('save-info')?.addEventListener('click', () => saveInfo($('info-input').value));
  $('clear-info')?.addEventListener('click', () => {
    $('info-input').value = '';
    updateInfoMeta();
    saveInfo('');
  });
  $('info-input')?.addEventListener('input', updateInfoMeta);

  $('pin-form')?.addEventListener('submit', onPinSubmit);

  for (const input of document.querySelectorAll('.pin-input')) {
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '').slice(0, 6);
    });
  }

  for (const dialog of document.querySelectorAll('.modal')) {
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !$('dashboard').hidden) {
      loadState({ quiet: true });
    }
  });
}

// --- Auth -----------------------------------------------------------------

function showAuth(mode, message = '') {
  authMode = mode;
  authBusy = false;
  state = null;

  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();

  $('auth-view').hidden = false;
  $('dashboard').hidden = true;
  $('setup-fields').hidden = mode !== 'setup';
  $('login-fields').hidden = mode !== 'login';
  $('auth-title').textContent = mode === 'setup' ? 'Atur PIN' : 'Masuk';
  $('auth-help').textContent =
    mode === 'setup'
      ? 'Buat PIN 6 digit untuk membuka halaman ini.'
      : 'Masukkan PIN 6 digit.';
  $('auth-submit').textContent = mode === 'setup' ? 'Simpan PIN' : 'Masuk';
  $('auth-note').textContent =
    mode === 'setup'
      ? 'Jangan bagikan PIN ini. Kalau lupa, hubungi pengelola.'
      : 'Sesi bertahan 7 hari di HP ini.';

  $('auth-form').reset();
  $('auth-error').textContent = message;
  delete $('auth-submit').dataset.idleText;

  window.setTimeout(() => {
    (mode === 'setup' ? $('setup-pin') : $('login-pin'))?.focus();
  }, 50);
}

async function onAuthSubmit(event) {
  event.preventDefault();
  if (authBusy) return;

  const errorNode = $('auth-error');
  errorNode.textContent = '';

  const pin =
    authMode === 'setup' ? $('setup-pin').value : $('login-pin').value;

  if (!/^\d{6}$/.test(pin)) {
    errorNode.textContent = 'PIN harus 6 digit.';
    (authMode === 'setup' ? $('setup-pin') : $('login-pin'))?.focus();
    return;
  }

  if (authMode === 'setup') {
    const repeat = $('setup-pin-repeat').value;
    if (pin !== repeat) {
      errorNode.textContent = 'Kedua PIN belum sama.';
      $('setup-pin-repeat')?.focus();
      return;
    }
    if (trivialPin(pin)) {
      errorNode.textContent =
        'PIN terlalu mudah. Hindari angka berulang atau berurutan.';
      $('setup-pin')?.focus();
      return;
    }
  }

  const submit = $('auth-submit');
  authBusy = true;
  setBusy(submit, true, authMode === 'setup' ? 'Menyimpan…' : 'Masuk…');

  try {
    await fetchJson(`/api/v1/admin/${authMode}`, {
      method: 'POST',
      body: JSON.stringify({ pin })
    });
    await loadState();
  } catch (problem) {
    if (problem.code === 'not_configured') {
      showAuth('setup');
    } else if (problem.code === 'already_configured') {
      showAuth('login', 'PIN sudah diatur. Masuk dengan PIN.');
    } else {
      errorNode.textContent = problem.message || 'Gagal masuk. Coba lagi.';
    }
  } finally {
    authBusy = false;
    setBusy(submit, false);
  }
}

async function logout() {
  try {
    await fetchJson('/api/v1/admin/logout', { method: 'POST' });
  } catch {
    // The local session view is cleared either way.
  }
  showAuth('login', 'Kamu sudah keluar.');
}

function trivialPin(pin) {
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

// --- Data loading ---------------------------------------------------------

function isAuthProblem(problem) {
  return Boolean(
    problem && (problem.code === 'unauthorized' || problem.code === 'not_configured')
  );
}

function handleAuthProblem(problem) {
  if (problem.code === 'not_configured') showAuth('setup');
  else showAuth('login', 'Sesi berakhir. Masuk lagi.');
}

async function api(path, options) {
  try {
    return await fetchJson(`/api/v1/admin${path}`, options);
  } catch (problem) {
    if (isAuthProblem(problem)) handleAuthProblem(problem);
    throw problem;
  }
}

function mutate(task) {
  const run = mutationQueue.then(task, task);
  mutationQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function loadState({ quiet = false } = {}) {
  try {
    await mutationQueue;
    const fresh = await api('/state');
    state = fresh;
    $('auth-view').hidden = true;
    $('dashboard').hidden = false;
    render();
  } catch (problem) {
    if (isAuthProblem(problem)) return;
    if (!quiet) toast(problem.message || 'Gagal memuat kondisi warung. Coba lagi.');
  }
}

async function detectQris() {
  try {
    const response = await fetch('/assets/qris.png', {
      method: 'HEAD',
      cache: 'no-store'
    });
    qrisOk = response.ok;
  } catch {
    qrisOk = false;
  }
  if (state) renderSetupWarning();
}

// --- Rendering ------------------------------------------------------------

function render() {
  if (!state) return;
  renderHeader();
  renderStatus();
  renderSetupWarning();
  renderInfo();
  renderComponents();
  renderItems();
  renderAllItems();
}

function renderHeader() {
  const pill = $('admin-status-pill');
  if (!pill) return;
  clear(pill);
  const open = state.store.isOpen;
  pill.className = `status-pill ${open ? 'is-open' : 'is-closed'}`;
  pill.appendChild(el('span', 'status-dot'));
  pill.appendChild(el('span', 'status-text', open ? 'Buka' : 'Tutup'));
}

function renderStatus() {
  const store = state.store;
  const card = $('status-card');
  card.className = `status-card ${store.isOpen ? 'is-open' : 'is-closed'}`;
  $('status-label').textContent = store.isOpen ? 'Warung buka' : 'Warung tutup';

  $('status-meta').textContent = store.updatedAt
    ? `Diperbarui ${timeAgo(store.updatedAt)} oleh ${actorLabel(store.updatedBy)}.`
    : 'Belum ada pembaruan.';

  const toggle = $('toggle-store');
  toggle.textContent = store.isOpen ? 'Tutup warung' : 'Buka warung';
  toggle.className = `btn ${store.isOpen ? 'btn-danger' : 'btn-primary'} btn-lg`;
  $('edit-close').hidden = store.isOpen;

  const detail = $('status-detail');
  clear(detail);

  if (store.isOpen) {
    detail.appendChild(
      el(
        'p',
        'muted',
        'Pesanan bisa dikirim. Stok bahan diperiksa otomatis. Menu yang bahannya habis tidak bisa dipesan.'
      )
    );
  } else {
    if (store.closureReason) {
      detail.appendChild(el('p', '', `Alasan: ${store.closureReason}`));
    }
    if (store.closureNote) {
      detail.appendChild(el('p', '', `Catatan: ${store.closureNote}`));
    }
    if (store.reopenEstimate) {
      detail.appendChild(el('p', '', `Perkiraan buka: ${store.reopenEstimate}`));
    }
    if (!detail.children.length) {
      detail.appendChild(
        el('p', 'muted', 'Belum ada keterangan. Isi lewat tombol Ubah info tutup.')
      );
    }
  }

  $('soldout-warning').hidden = !state.meta.allSoldOut;
}

function renderSetupWarning() {
  const warning = $('setup-warning');
  const list = $('setup-warning-detail');
  if (!warning || !list || !state) return;

  const missing = [];
  if (!state.config.waConfigured) missing.push('Nomor WhatsApp');
  if (!state.config.stallAddressConfigured) missing.push('Alamat warung');
  if (!state.config.mapsConfigured) missing.push('Tautan peta');
  if (qrisOk === false) missing.push('Gambar QRIS');

  if (!missing.length) {
    warning.hidden = true;
    return;
  }

  warning.hidden = false;
  clear(list);
  for (const label of missing) {
    list.appendChild(el('li', '', `${label} belum diatur.`));
  }
}

function updateInfoMeta() {
  const input = $('info-input');
  const value = input.value;
  $('info-count').textContent = `${value.length}/80`;
  $('info-preview').textContent = value.trim()
    ? `Akan tampil: “${value.trim()}”`
    : 'Belum ada info di atas menu.';
}

function renderInfo() {
  const input = $('info-input');
  const current = state.store.info || '';
  if (document.activeElement !== input) input.value = current;
  updateInfoMeta();
}

function renderComponents() {
  const holder = $('component-rows');
  clear(holder);

  if (!state.components.length) {
    holder.appendChild(el('p', 'muted', 'Belum ada bahan aktif.'));
    return;
  }

  for (const component of state.components) {
    holder.appendChild(
      switchRow({
        title: component.name,
        impact: componentImpact(component.id),
        meta: component.updatedAt
          ? `Diperbarui ${timeAgo(component.updatedAt)} oleh ${actorLabel(
              component.updatedBy
            )}.`
          : '',
        available: component.isAvailable,
        onToggle: (row, current) => toggleComponent(component, row, current)
      })
    );
  }
}

function renderItems() {
  const holder = $('item-rows');
  clear(holder);

  const items = state.items.filter(
    (item) =>
      !item.isAddon && item.components.filter((component) => !component.optional).length === 0
  );

  if (!items.length) {
    holder.appendChild(el('p', 'muted', 'Semua menu memakai stok bahan.'));
    return;
  }

  for (const item of items) {
    holder.appendChild(
      switchRow({
        title: item.name,
        impact: 'Tidak memakai stok bahan. Tandai kalau menu ini habis hari ini.',
        meta: item.updatedAt
          ? `Diperbarui ${timeAgo(item.updatedAt)} oleh ${actorLabel(item.updatedBy)}.`
          : '',
        available: item.isAvailable,
        onToggle: (row, current) => toggleItem(item, row, current)
      })
    );
  }
}

function renderAllItems() {
  const holder = $('all-items');
  clear(holder);

  for (const item of state.items) {
    const status = itemStatus(item);
    const row = el('div', 'all-item');
    const name = el('span', 'all-item-name', item.name);
    if (status.note) name.appendChild(el('span', 'all-item-note', status.note));
    row.appendChild(name);
    row.appendChild(el('span', `all-item-status ${status.className}`, status.label));
    holder.appendChild(row);
  }
}

function switchRow({ title, impact, meta, available, onToggle }) {
  const row = el('button', 'switch-row');
  row.type = 'button';
  row.setAttribute('role', 'switch');
  row.setAttribute('aria-checked', String(available));

  const main = el('span', 'switch-main');
  main.appendChild(el('span', 'switch-title', title));
  main.appendChild(el('span', 'switch-impact', impact));
  if (meta) main.appendChild(el('span', 'switch-impact', meta));
  row.appendChild(main);

  row.appendChild(el('span', 'switch-state', available ? 'Tersedia' : 'Habis'));

  const track = el('span', 'switch');
  track.appendChild(el('span', 'switch-thumb'));
  row.appendChild(track);

  row.addEventListener('click', () => onToggle(row, available));
  return row;
}

function componentImpact(id) {
  switch (id) {
    case 'mie':
    case 'ayam':
      return 'Mie Ayam Biasa, Mie Ayam Bakso, Mie Ayam Ceker, dan Mie Ayam Bakso Ceker ikut habis.';
    case 'bakso':
      return 'Mie Ayam Bakso, Mie Ayam Bakso Ceker, dan tambahan Bakso ikut habis.';
    case 'ceker':
      return 'Mie Ayam Ceker, Mie Ayam Bakso Ceker, dan Ceker ikut habis.';
    case 'pangsit':
      return 'Pangsit ikut habis.';
    case 'sayur':
      return 'Mie tetap dijual tanpa sayur.';
    default:
      return 'Menu yang memakai bahan ini ikut habis.';
  }
}

function itemStatus(item) {
  if (item.available) {
    const optional = item.components
      .filter((component) => component.optional && !component.available)
      .map((component) => component.name);

    return {
      label: 'Tersedia',
      className: 'is-yes',
      note: optional.length
        ? `${optional.join(', ')} habis. Menu tetap dijual tanpa ${optional
            .join(', ')
            .toLowerCase()}.`
        : ''
    };
  }

  if (!item.isAvailable) {
    return {
      label: 'Habis',
      className: 'is-no',
      note: 'Ditandai habis.'
    };
  }

  const missing = item.components
    .filter((component) => !component.optional && !component.available)
    .map((component) => component.name);

  if (missing.length) {
    return {
      label: 'Habis',
      className: 'is-no',
      note: `${missing.join(', ')} habis.`
    };
  }

  return {
    label: 'Habis',
    className: 'is-no',
    note: 'Bahan tidak aktif.'
  };
}

// --- Mutations ------------------------------------------------------------

async function toggleComponent(component, row, current) {
  row.setAttribute('aria-busy', 'true');
  const next = !current;

  try {
    const fresh = await mutate(() =>
      api(`/components/${component.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available: next })
      })
    );
    state = fresh;
    render();
    toast(`${component.name} ${next ? 'tersedia' : 'habis'}.`, {
      actionLabel: 'Urungkan',
      duration: 7000,
      onAction: () => undoComponent(component.id, current)
    });
  } catch (problem) {
    row.removeAttribute('aria-busy');
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Stok gagal disimpan. Coba lagi.');
    }
  }
}

async function undoComponent(id, available) {
  try {
    const fresh = await mutate(() =>
      api(`/components/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available })
      })
    );
    state = fresh;
    render();
    toast('Stok dikembalikan.');
  } catch (problem) {
    if (!isAuthProblem(problem)) toast('Stok gagal dikembalikan. Coba lagi.');
  }
}

async function toggleItem(item, row, current) {
  row.setAttribute('aria-busy', 'true');
  const next = !current;

  try {
    const fresh = await mutate(() =>
      api(`/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available: next })
      })
    );
    state = fresh;
    render();
    toast(`${item.name} ${next ? 'tersedia' : 'habis'}.`, {
      actionLabel: 'Urungkan',
      duration: 7000,
      onAction: () => undoItem(item.id, current)
    });
  } catch (problem) {
    row.removeAttribute('aria-busy');
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Stok gagal disimpan. Coba lagi.');
    }
  }
}

async function undoItem(id, available) {
  try {
    const fresh = await mutate(() =>
      api(`/items/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ available })
      })
    );
    state = fresh;
    render();
    toast('Stok dikembalikan.');
  } catch (problem) {
    if (!isAuthProblem(problem)) toast('Stok gagal dikembalikan. Coba lagi.');
  }
}

async function saveInfo(value) {
  const info = String(value || '').trim();
  try {
    const fresh = await mutate(() =>
      api('/store/info', {
        method: 'PATCH',
        body: JSON.stringify({ info })
      })
    );
    state = fresh;
    render();
    toast(info ? 'Info disimpan.' : 'Info dikosongkan.');
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Info gagal disimpan. Coba lagi.');
    }
  }
}

async function confirmOpen() {
  const button = $('open-confirm');
  setBusy(button, true, 'Membuka…');

  try {
    const fresh = await mutate(() => api('/store/open', { method: 'POST' }));
    state = fresh;
    $('open-dialog').close();
    render();
    toast('Warung buka. Stok sudah diatur ulang jadi tersedia.');
  } catch (problem) {
    $('open-dialog').close();
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Warung gagal dibuka. Coba lagi.');
    }
  } finally {
    setBusy(button, false);
  }
}

function openCloseDialog() {
  if (!state) return;

  const form = $('close-form');
  form.reset();
  $('close-error').textContent = '';

  const reason = state.store.closureReason;
  if (reason) {
    const input = [...form.querySelectorAll('input[name="close-reason"]')].find(
      (radio) => radio.value === reason
    );
    if (input) input.checked = true;
  }

  $('close-note').value = state.store.closureNote || '';
  $('close-estimate').value = state.store.reopenEstimate || '';
  $('close-dialog').showModal();
}

async function confirmClose(event) {
  event.preventDefault();
  if (!state) return;

  const form = $('close-form');
  const reason = form.querySelector('input[name="close-reason"]:checked')?.value;
  const note = $('close-note').value.trim();
  const reopenEstimate = $('close-estimate').value.trim();
  const errorNode = $('close-error');
  errorNode.textContent = '';

  if (!reason) {
    errorNode.textContent = 'Pilih alasan tutup.';
    return;
  }
  if (reason === 'Lainnya' && !note) {
    errorNode.textContent = 'Alasan Lainnya perlu catatan.';
    $('close-note').focus();
    return;
  }

  const button = $('close-confirm');
  setBusy(button, true, 'Menutup…');

  try {
    const fresh = await mutate(() =>
      api('/store/close', {
        method: 'POST',
        body: JSON.stringify({ reason, note, reopenEstimate })
      })
    );
    state = fresh;
    $('close-dialog').close();
    render();
    toast('Warung tutup.');
  } catch (problem) {
    if (isAuthProblem(problem)) {
      $('close-dialog').close();
    } else {
      errorNode.textContent = problem.message || 'Warung gagal ditutup. Coba lagi.';
    }
  } finally {
    setBusy(button, false);
  }
}

async function onPinSubmit(event) {
  event.preventDefault();

  const current = $('current-pin').value;
  const next = $('new-pin').value;
  const repeat = $('repeat-pin').value;
  const errorNode = $('pin-error');
  errorNode.textContent = '';

  if (!/^\d{6}$/.test(current)) {
    errorNode.textContent = 'PIN sekarang harus 6 digit.';
    $('current-pin').focus();
    return;
  }
  if (!/^\d{6}$/.test(next)) {
    errorNode.textContent = 'PIN baru harus 6 digit.';
    $('new-pin').focus();
    return;
  }
  if (next !== repeat) {
    errorNode.textContent = 'PIN baru dan ulangannya belum sama.';
    $('repeat-pin').focus();
    return;
  }
  if (next === current) {
    errorNode.textContent = 'PIN baru harus berbeda dari PIN sekarang.';
    $('new-pin').focus();
    return;
  }
  if (trivialPin(next)) {
    errorNode.textContent =
      'PIN terlalu mudah. Hindari angka berulang atau berurutan.';
    $('new-pin').focus();
    return;
  }

  pendingPin = { current, next };
  $('pin-dialog').showModal();
}

async function confirmPinChange() {
  if (!pendingPin) return;

  const { current, next } = pendingPin;
  const button = $('pin-confirm');
  setBusy(button, true, 'Menyimpan…');

  try {
    await mutate(() =>
      api('/pin', {
        method: 'POST',
        body: JSON.stringify({ currentPin: current, newPin: next })
      })
    );
    pendingPin = null;
    $('pin-dialog').close();
    $('pin-form').reset();
    $('pin-error').textContent = '';
    toast('PIN diganti. Sesi di HP lain sudah berakhir.');
  } catch (problem) {
    $('pin-dialog').close();
    pendingPin = null;
    if (!isAuthProblem(problem)) {
      $('pin-error').textContent = problem.message || 'PIN gagal diganti. Coba lagi.';
    }
  } finally {
    setBusy(button, false);
  }
}
