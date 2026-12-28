// Operator dashboard: PIN auth, open/close, info, component stock, item stock.
// Every write is serialized so two quick switches cannot overwrite each other.

import { initPhotoEditor, openPhotoEditor } from './image-prep.js';
import {
  Rp,
  actorLabel,
  applyBrandLogo,
  clear,
  el,
  fetchJson,
  setBusy,
  timeAgo,
  toast
} from './util.js';

const $ = (id) => document.getElementById(id);

let state = null;
let editorState = null;
let pendingRemove = null;
let authMode = 'login';
let authBusy = false;
let qrisOk = null;
let mutationQueue = Promise.resolve();
let pendingPin = null;

init();

function init() {
  wireEvents();
  initPhotoEditor();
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
  $('toggle-schedule')?.addEventListener('click', toggleSchedule);

  $('open-confirm')?.addEventListener('click', confirmOpen);
  $('open-cancel')?.addEventListener('click', () => $('open-dialog')?.close());
  $('close-form')?.addEventListener('submit', confirmClose);
  $('close-cancel')?.addEventListener('click', () => $('close-dialog')?.close());
  $('pin-confirm')?.addEventListener('click', confirmPinChange);
  $('pin-cancel')?.addEventListener('click', () => $('pin-dialog')?.close());
  $('remove-item-confirm')?.addEventListener('click', confirmRemoveItem);
  $('remove-item-cancel')?.addEventListener('click', () =>
    $('remove-item-dialog')?.close()
  );
  $('remove-item-dialog')?.addEventListener('close', () => {
    pendingRemove = null;
  });
  $('new-item-form')?.addEventListener('submit', onNewItemSubmit);
  $('new-component-form')?.addEventListener('submit', onNewComponentSubmit);
  $('hero-input')?.addEventListener('change', (event) =>
    uploadSlot('hero', event.target.files[0])
  );
  $('qris-input')?.addEventListener('change', (event) =>
    uploadSlot('qris', event.target.files[0])
  );
  $('logo-input')?.addEventListener('change', (event) =>
    uploadSlot('logo', event.target.files[0])
  );
  $('pin-dialog')?.addEventListener('close', () => {
    pendingPin = null;
  });

  $('save-info')?.addEventListener('click', () => saveInfo($('info-input').value));
  $('save-contact')?.addEventListener('click', saveContact);
  $('contact-address')?.addEventListener('input', fitAddress);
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
      ? 'Jangan bagikan PIN ini.'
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
    const [fresh, editor] = await Promise.all([api('/state'), api('/editor')]);
    state = fresh;
    editorState = editor;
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
  applyBrandLogo(state.config.logoUrl);
  renderHeader();
  renderStatus();
  renderSetupWarning();
  renderContact();
  renderInfo();
  renderComponents();
  renderItems();
  renderEditor();
  renderSlotPreviews();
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
  renderSchedule();
}

// Auto hours (ADR-0015). The times are fixed in the Worker cron; this row
// only turns the schedule on or off and explains what it will do next.
function renderSchedule() {
  const button = $('toggle-schedule');
  const note = $('schedule-note');
  if (!button || !note) return;

  const schedule = state.schedule || { auto: true, holdDate: null };
  // Same WIB arithmetic as src/schedule.js: UTC+7, no DST.
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const today = wib.toISOString().slice(0, 10);
  const isSunday = wib.getUTCDay() === 0;

  button.textContent = schedule.auto
    ? 'Matikan jam otomatis'
    : 'Nyalakan jam otomatis';

  if (!schedule.auto) {
    note.textContent = 'Warung cuma buka dan tutup kalau kamu tekan sendiri.';
  } else if (!state.store.isOpen && schedule.holdDate === today) {
    note.textContent =
      'Kamu tutup manual tadi pagi. Buka otomatis hari ini dilewati, besok jalan lagi.';
  } else if (isSunday && !state.store.isOpen) {
    note.textContent = 'Hari Minggu warung libur. Buka lagi Senin jam 10.00.';
  } else {
    note.textContent =
      'Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.';
  }
}

async function toggleSchedule() {
  if (!state) return;
  const button = $('toggle-schedule');
  const next = !(state.schedule && state.schedule.auto);

  setBusy(button, true, 'Menyimpan…');
  try {
    const fresh = await mutate(() =>
      api('/store/schedule', {
        method: 'PATCH',
        body: JSON.stringify({ auto: next })
      })
    );
    state = fresh;
    render();
    toast(
      next
        ? 'Jam otomatis nyala. Senin–Sabtu, buka 10.00, tutup 17.00.'
        : 'Jam otomatis dimatikan.'
    );
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Gagal mengubah jam otomatis. Coba lagi.');
    }
  } finally {
    setBusy(button, false);
    // setBusy restores the label it saved before the request, which is stale
    // after a successful flip; redraw the row so the button matches state.
    renderSchedule();
  }
}

function renderSetupWarning() {
  const warning = $('setup-warning');
  const list = $('setup-warning-detail');
  if (!warning || !list || !state) return;

  const missing = [];
  if (!state.config.waConfigured) missing.push('Nomor WhatsApp');
  if (!state.config.stallAddressConfigured) missing.push('Alamat warung');
  if (!state.config.mapsConfigured) missing.push('Tautan peta');
  if (!state.config.qrisUrl && qrisOk === false) missing.push('Gambar QRIS');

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

// --- Menu editor (ADR-0010) ---------------------------------------------
// Edits item content and images straight into D1/R2. No redeploy, no git.

const CATEGORY_LABELS = { menu: 'Mie', tambahan: 'Tambahan', minuman: 'Minuman' };

function renderEditor() {
  const holder = $('editor-items');
  if (!holder) return;
  clear(holder);

  const items = editorState?.items || [];
  if (!items.length) {
    holder.appendChild(el('p', 'muted', 'Belum ada menu.'));
    return;
  }

  for (const item of items) {
    holder.appendChild(buildEditorRow(item));
  }
}

function field(labelText, input) {
  const wrap = el('label', 'editor-field');
  wrap.appendChild(el('span', 'field-label', labelText));
  wrap.appendChild(input);
  return wrap;
}

function textInput(value, attrs = {}) {
  const input = document.createElement('input');
  input.className = 'input';
  input.type = attrs.type || 'text';
  if (attrs.maxlength) input.maxLength = attrs.maxlength;
  if (attrs.placeholder) input.placeholder = attrs.placeholder;
  if (attrs.inputmode) input.inputMode = attrs.inputmode;
  if (attrs.min !== undefined) input.min = String(attrs.min);
  if (attrs.step) input.step = attrs.step;
  input.value = value ?? '';
  input.autocomplete = 'off';
  return input;
}

function buildEditorRow(item) {
  const row = el('div', 'editor-row');
  if (!item.isActive) row.classList.add('is-hidden-item');

  // Photo + upload
  const photoWrap = el('div', 'editor-photo');
  const img = document.createElement('img');
  img.className = 'editor-thumb';
  img.alt = item.name || 'Foto menu';
  img.loading = 'lazy';
  if (item.imageUrl) {
    img.src = item.imageUrl;
    img.addEventListener('error', () => {
      img.src = '/assets/bowl.svg';
    }, { once: true });
  } else {
    img.src = '/assets/bowl.svg';
  }
  photoWrap.appendChild(img);

  const uploadLabel = el('label', 'btn btn-secondary btn-md editor-upload-label', 'Ganti foto');
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = 'image/jpeg,image/png,image/webp';
  fileInput.className = 'visually-hidden';
  fileInput.setAttribute('aria-label', `Ganti foto ${item.name}`);
  uploadLabel.appendChild(fileInput);
  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) uploadItemImage(item.id, fileInput.files[0]);
    fileInput.value = '';
  });
  photoWrap.appendChild(uploadLabel);
  photoWrap.appendChild(
    el('p', 'field-help', 'JPG/PNG/WebP. Bisa diputar dan dipotong.')
  );
  row.appendChild(photoWrap);

  // Editable fields
  const fields = el('div', 'editor-fields');
  const nameInput = textInput(item.name, { maxlength: 60 });
  fields.appendChild(field('Nama menu', nameInput));

  const descInput = textInput(item.description || '', { maxlength: 160 });
  fields.appendChild(field('Keterangan', descInput));
  const descCount = el('span', 'counter', `${descInput.value.length}/160`);
  descInput.addEventListener('input', () => {
    descCount.textContent = `${descInput.value.length}/160`;
  });
  const descMeta = el('div', 'field-meta');
  descMeta.appendChild(el('span', 'field-help', 'Satu kalimat pendek.'));
  descMeta.appendChild(descCount);
  fields.appendChild(descMeta);

  const priceInput = textInput(item.price, {
    type: 'number', inputmode: 'numeric', min: 0, step: 500, placeholder: '11000'
  });
  fields.appendChild(field('Harga (Rp)', priceInput));

  const catSelect = document.createElement('select');
  catSelect.className = 'input';
  for (const [key, label] of Object.entries(CATEGORY_LABELS)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = label;
    if (item.category === key) opt.selected = true;
    catSelect.appendChild(opt);
  }
  fields.appendChild(field('Kategori', catSelect));

  // Component links (required/optional). Single source of truth for the
  // save payload; the server re-validates everything again.
  const linksWrap = el('div', 'editor-links');
  linksWrap.appendChild(el('p', 'field-label', 'Bahan menu ini'));
  const linkChecks = new Map();
  const components = editorState?.components || [];
  if (!components.length) {
    linksWrap.appendChild(el('p', 'field-help', 'Belum ada bahan. Tambah bahan di bawah dulu.'));
  }
  for (const comp of components) {
    const current = (item.links || []).find((l) => l.id === comp.id);
    const chip = el('label', 'editor-link-chip');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = Boolean(current);
    box.dataset.component = comp.id;
    box.addEventListener('change', () => {
      optBox.disabled = !box.checked;
      if (!box.checked) optBox.checked = false;
    });
    const optBox = document.createElement('input');
    optBox.type = 'checkbox';
    optBox.checked = Boolean(current?.optional);
    optBox.disabled = !box.checked;
    optBox.dataset.componentOptional = comp.id;
    chip.appendChild(box);
    chip.appendChild(el('span', '', comp.name));
    const optLabel = el('span', 'editor-link-opt');
    optLabel.appendChild(optBox);
    optLabel.appendChild(el('span', '', 'boleh tidak pakai'));
    chip.appendChild(optLabel);
    linksWrap.appendChild(chip);
    linkChecks.set(comp.id, { box, optBox });
  }
  fields.appendChild(linksWrap);

  const errorNode = el('p', 'field-error');
  errorNode.setAttribute('role', 'alert');
  fields.appendChild(errorNode);

  // Actions
  const actions = el('div', 'button-row editor-actions');
  const saveBtn = el('button', 'btn btn-primary btn-lg', 'Simpan menu');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', () =>
    saveEditorItem(item, { nameInput, descInput, priceInput, catSelect, linkChecks, errorNode, saveBtn })
  );
  actions.appendChild(saveBtn);

  const visibilityBtn = el(
    'button',
    'btn btn-ghost btn-lg',
    item.isActive ? 'Sembunyikan' : 'Tampilkan'
  );
  visibilityBtn.type = 'button';
  visibilityBtn.addEventListener('click', () =>
    toggleItemVisibility(item, visibilityBtn)
  );
  actions.appendChild(visibilityBtn);

  const removeBtn = el('button', 'btn btn-ghost btn-lg editor-danger', 'Hapus');
  removeBtn.type = 'button';
  removeBtn.addEventListener('click', () => {
    pendingRemove = item;
    $('remove-item-text').textContent =
      `Menu "${item.name}" akan dihapus dari daftar. ` +
      'Pembeli tidak lagi melihatnya. Tindakan ini tidak bisa dibatalkan.';
    $('remove-item-dialog')?.showModal();
  });
  actions.appendChild(removeBtn);
  fields.appendChild(actions);

  row.appendChild(fields);
  return row;
}

async function saveEditorItem(item, refs) {
  const { nameInput, descInput, priceInput, catSelect, linkChecks, errorNode, saveBtn } = refs;
  errorNode.textContent = '';

  const name = nameInput.value.trim();
  const description = descInput.value.trim();
  const price = Number(priceInput.value);
  if (name.length < 1 || name.length > 60) {
    errorNode.textContent = 'Nama menu harus 1 sampai 60 karakter.';
    nameInput.focus();
    return;
  }
  if (description.length > 160) {
    errorNode.textContent = 'Keterangan maksimal 160 karakter.';
    descInput.focus();
    return;
  }
  if (!Number.isInteger(price) || price < 0) {
    errorNode.textContent = 'Harga belum benar. Isi angka rupiah.';
    priceInput.focus();
    return;
  }

  const links = [];
  for (const [id, { box, optBox }] of linkChecks.entries()) {
    if (box.checked) links.push({ id, optional: optBox.checked && id === 'sayur' });
  }
  const optionalBad = [...linkChecks.entries()].find(
    ([id, { box, optBox }]) => box.checked && optBox.checked && id !== 'sayur'
  );
  if (optionalBad) {
    errorNode.textContent = 'Hanya sayur yang boleh "boleh tidak pakai".';
    return;
  }

  setBusy(saveBtn, true, 'Menyimpan…');
  try {
    const fresh = await mutate(async () => {
      const afterContent = await api(`/editor/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          description,
          price,
          category: catSelect.value,
          imageUrl: refs.imageUrl !== undefined ? refs.imageUrl : (item.imageUrl || '')
        })
      });
      const afterLinks = await api(`/editor/items/${item.id}/links`, {
        method: 'PUT',
        body: JSON.stringify({ links })
      });
      return afterLinks || afterContent;
    });
    editorState = fresh;
    toast(`Menu "${name}" disimpan.`);
    // Reload stock state too so prices/stock stay consistent everywhere.
    await loadState({ quiet: true });
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      errorNode.textContent = problem.message || 'Menu gagal disimpan. Coba lagi.';
    }
  } finally {
    setBusy(saveBtn, false);
  }
}

async function toggleItemVisibility(item, button) {
  setBusy(button, true, 'Menyimpan…');
  try {
    const fresh = await mutate(() =>
      api(`/editor/items/${item.id}/active`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !item.isActive })
      })
    );
    editorState = fresh;
    toast(item.isActive ? `Menu "${item.name}" disembunyikan.` : `Menu "${item.name}" ditampilkan.`);
    await loadState({ quiet: true });
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Menu gagal diubah. Coba lagi.');
    }
  } finally {
    setBusy(button, false);
  }
}

async function confirmRemoveItem() {
  if (!pendingRemove) return;
  const item = pendingRemove;
  const button = $('remove-item-confirm');
  setBusy(button, true, 'Menghapus…');
  try {
    const fresh = await mutate(() =>
      api(`/editor/items/${item.id}`, { method: 'DELETE' })
    );
    editorState = fresh;
    $('remove-item-dialog')?.close();
    toast(`Menu "${item.name}" dihapus.`);
    await loadState({ quiet: true });
  } catch (problem) {
    $('remove-item-dialog')?.close();
    if (!isAuthProblem(problem)) {
      toast(problem.message || 'Menu gagal dihapus. Coba lagi.');
    }
  } finally {
    setBusy(button, false);
  }
}

async function uploadItemImage(itemId, file) {
  const prepared = await preparePhoto(file, 'item');
  if (!prepared) return;
  try {
    const fresh = await mutate(async () => {
      const response = await fetch(`/api/v1/admin/editor/items/${itemId}/image`, {
        method: 'POST',
        body: prepared.blob
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const message = data?.error?.message || 'Foto gagal diunggah. Coba lagi.';
        const err = new Error(message);
        err.code = data?.error?.code || 'error';
        err.status = response.status;
        throw err;
      }
      return data;
    });
    editorState = fresh;
    toast('Foto menu diganti.');
    await loadState({ quiet: true });
  } catch (problem) {
    if (isAuthProblem(problem)) {
      handleAuthProblem(problem);
      return;
    }
    toast(problem.message || 'Foto gagal diunggah. Coba lagi.');
  }
}

async function uploadSlot(slot, file) {
  const prepared = await preparePhoto(file, slot);
  if (!prepared) return;
  try {
    const fresh = await mutate(async () => {
      const response = await fetch(`/api/v1/admin/editor/${slot}`, {
        method: 'POST',
        body: prepared.blob
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const message = data?.error?.message || 'Gambar gagal diunggah. Coba lagi.';
        const err = new Error(message);
        err.code = data?.error?.code || 'error';
        err.status = response.status;
        throw err;
      }
      return data;
    });
    editorState = fresh;
    applyBrandLogo(fresh.config.logoUrl);
    toast(
      slot === 'hero'
        ? 'Foto besar diganti.'
        : slot === 'qris'
          ? 'QRIS diganti.'
          : 'Logo diganti.'
    );
    renderSlotPreviews();
  } catch (problem) {
    if (isAuthProblem(problem)) {
      handleAuthProblem(problem);
      return;
    }
    toast(problem.message || 'Gambar gagal diunggah. Coba lagi.');
  }
}

// Opens the crop editor. Returns null when the operator cancels or the
// file cannot be decoded on this device.
async function preparePhoto(file, kind) {
  if (!file) return null;
  try {
    return await openPhotoEditor(file, kind);
  } catch (problem) {
    toast(problem.message || 'Foto tidak bisa dibuka. Coba foto lain.');
    return null;
  }
}

function setPreview(id, url, fallback) {
  const preview = $(id);
  if (!preview) return;
  preview.hidden = false;
  preview.onerror = () => {
    preview.onerror = null;
    preview.src = fallback;
  };
  preview.src = url || fallback;
}

function renderSlotPreviews() {
  const config = editorState?.config || {};
  setPreview('logo-preview', config.logoUrl, '/assets/favicon.svg');
  setPreview('hero-preview', config.heroUrl, '/assets/hero.jpg');
  // There is no static QRIS file in the repo (a real code must never be
  // committed), so an empty slot shows no preview instead of a broken image.
  const qris = $('qris-preview');
  if (qris && !config.qrisUrl) {
    qris.hidden = true;
    qris.removeAttribute('src');
    return;
  }
  setPreview('qris-preview', config.qrisUrl, '/assets/qris.png');
}

async function onNewItemSubmit(event) {
  event.preventDefault();
  const errorNode = $('new-item-error');
  errorNode.textContent = '';

  const id = $('new-item-id').value.trim().toLowerCase();
  const name = $('new-item-name').value.trim();
  const price = Number($('new-item-price').value);
  const category = $('new-item-category').value;
  const description = $('new-item-desc').value.trim();

  if (!/^[a-z0-9-]{2,60}$/.test(id)) {
    errorNode.textContent = 'Nama pendek belum benar. Pakai huruf kecil dan tanda hubung.';
    $('new-item-id').focus();
    return;
  }
  if (name.length < 1 || name.length > 60) {
    errorNode.textContent = 'Nama menu harus 1 sampai 60 karakter.';
    $('new-item-name').focus();
    return;
  }
  if (!Number.isInteger(price) || price < 0) {
    errorNode.textContent = 'Harga belum benar. Isi angka rupiah.';
    $('new-item-price').focus();
    return;
  }

  const submit = event.target.querySelector('button[type="submit"]');
  setBusy(submit, true, 'Menambah…');
  try {
    const fresh = await mutate(() =>
      api('/editor/items', {
        method: 'POST',
        body: JSON.stringify({ id, name, description, price, category, isAddon: false, imageUrl: '' })
      })
    );
    editorState = fresh;
    event.target.reset();
    toast(`Menu "${name}" ditambah. Ganti fotonya di daftar atas.`);
    await loadState({ quiet: true });
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      errorNode.textContent = problem.message || 'Menu gagal ditambah. Coba lagi.';
    }
  } finally {
    setBusy(submit, false);
  }
}

async function onNewComponentSubmit(event) {
  event.preventDefault();
  const errorNode = $('new-component-error');
  errorNode.textContent = '';

  const id = $('new-component-id').value.trim().toLowerCase();
  const name = $('new-component-name').value.trim();
  if (!/^[a-z0-9-]{2,40}$/.test(id) || name.length < 1 || name.length > 40) {
    errorNode.textContent = 'Nama pendek pakai huruf kecil dan tanda hubung. Nama bahan 1–40 karakter.';
    return;
  }

  const submit = event.target.querySelector('button[type="submit"]');
  setBusy(submit, true, 'Menambah…');
  try {
    const fresh = await mutate(() =>
      api('/editor/components', {
        method: 'POST',
        body: JSON.stringify({ id, name })
      })
    );
    editorState = fresh;
    event.target.reset();
    toast(`Bahan "${name}" ditambah.`);
    await loadState({ quiet: true });
  } catch (problem) {
    if (!isAuthProblem(problem)) {
      errorNode.textContent = problem.message || 'Bahan gagal ditambah. Coba lagi.';
    }
  } finally {
    setBusy(submit, false);
  }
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

function renderContact() {
  const contact = state.contact || {};

  const address = $('contact-address');
  if (address && document.activeElement !== address) {
    address.value =
      contact.stallAddress ?? (state.config.stallAddressConfigured ? state.config.stallAddress : '');
  }
  fitAddress();

  const wa = $('contact-wa');
  if (wa && document.activeElement !== wa) {
    wa.value = contact.waNumber ?? (state.config.waConfigured ? state.config.waNumber : '');
  }
}

// The address is long and must stay readable on a phone, so the textarea grows
// with its content instead of clipping it behind an inner scrollbar.
function fitAddress() {
  const address = $('contact-address');
  if (!address) return;
  address.style.height = 'auto';
  const border = address.offsetHeight - address.clientHeight;
  address.style.height = `${Math.min(address.scrollHeight + border, 220)}px`;
}

async function saveContact() {
  const button = $('save-contact');
  const problem = $('contact-error');
  const address = $('contact-address').value.replace(/\s+/g, ' ').trim();
  const wa = $('contact-wa').value.trim();
  problem.textContent = '';

  if (address.length > 160) {
    problem.textContent = 'Alamat maksimal 160 karakter.';
    return;
  }

  setBusy(button, true, 'Menyimpan…');
  try {
    const fresh = await mutate(() =>
      api('/store/contact', {
        method: 'PATCH',
        body: JSON.stringify({ stallAddress: address, waNumber: wa })
      })
    );
    state = fresh;
    render();
    toast('Kontak warung disimpan.');
  } catch (err) {
    if (!isAuthProblem(err)) {
      problem.textContent = err.message || 'Kontak gagal disimpan. Coba lagi.';
    }
  } finally {
    setBusy(button, false);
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
