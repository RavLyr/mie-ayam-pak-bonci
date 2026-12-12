// Cart model, drawer, checkout re-validation, and WhatsApp message.

import {
  Rp,
  clear,
  copyText,
  el,
  fetchJson,
  randomCode,
  selectText,
  setBusy,
  storageGet,
  storageSet,
  storageRemove,
  toast
} from './util.js';

const CART_KEY = 'pb.cart.v1';
const TICKET_KEY = 'pb.ticket.v1';
const MAX_LINE = 10;
const MAX_ITEM = 10;
const MAX_UNITS = 20;

let menu = null;
let cart = loadCart();
let currentStep = 1;
let lastFocused = null;
let lastMessage = '';
let submitting = false;
let pendingForm = null;
let orderDone = false;
let qrisSrc = null;

// The payment step holds the next action for a few seconds so the customer
// reads the QRIS and the amount before moving on. It paces the flow; it does
// not verify anything. The app never sees the proof image.
const PAY_LOCK_SECONDS = 5;
let payLocked = true;
let payRemaining = PAY_LOCK_SECONDS;
let payTimer = null;

function newUid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function sanitizeLine(line) {
  if (!line || typeof line !== 'object') return null;
  if (typeof line.itemId !== 'string' || !line.itemId) return null;
  const qty = Number(line.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_LINE) return null;
  const addons = {};
  const bakso = line.addons && Number(line.addons.bakso);
  if (Number.isInteger(bakso) && bakso > 0) addons.bakso = Math.min(MAX_LINE, bakso);
  return {
    uid: typeof line.uid === 'string' && line.uid ? line.uid : newUid(),
    itemId: line.itemId,
    qty,
    sayur: line.sayur === true,
    addons,
    note: typeof line.note === 'string' ? line.note.slice(0, 100) : ''
  };
}

function loadCart() {
  const stored = storageGet(CART_KEY, []);
  if (!Array.isArray(stored)) return [];
  return stored.map(sanitizeLine).filter(Boolean);
}

function saveCart() {
  storageSet(CART_KEY, cart);
}

function findItem(itemId) {
  return menu ? menu.items.find((item) => item.id === itemId) : null;
}

function baksoItem() {
  return menu ? menu.items.find((item) => item.id === 'bakso') : null;
}

function isPerBowl(item) {
  return item.category === 'menu';
}

function sayurComponent(item) {
  return item.components.find((component) => component.id === 'sayur' && component.optional);
}

function sayurAvailable(item) {
  const component = sayurComponent(item);
  return Boolean(component && component.available);
}

function itemQty(itemId) {
  return cart
    .filter((line) => line.itemId === itemId)
    .reduce((total, line) => total + line.qty, 0);
}

function baksoPortions() {
  return cart.reduce(
    (total, line) => total + line.qty * (line.addons.bakso || 0),
    0
  );
}

function totalUnits() {
  return cart.reduce(
    (total, line) => total + line.qty + line.qty * (line.addons.bakso || 0),
    0
  );
}

function lineBase(line) {
  const item = findItem(line.itemId);
  return item ? item.price * line.qty : 0;
}

function lineAddonTotal(line) {
  const addon = baksoItem();
  const portions = line.addons.bakso || 0;
  return addon ? addon.price * portions * line.qty : 0;
}

function lineTotal(line) {
  return lineBase(line) + lineAddonTotal(line);
}

function cartTotal() {
  return cart.reduce((total, line) => total + lineTotal(line), 0);
}

function canAddBowls(line, bowls, addonPerBowl) {
  const item = findItem(line.itemId);
  if (!item) return 'Menu tidak ditemukan. Muat ulang halaman.';
  if (itemQty(line.itemId) + bowls > MAX_ITEM) {
    return `Maksimal ${MAX_ITEM} porsi untuk menu ini.`;
  }
  if (line.qty + bowls > MAX_LINE) {
    return `Maksimal ${MAX_LINE} porsi per baris.`;
  }
  if (
    addonPerBowl > 0 &&
    baksoPortions() + bowls * addonPerBowl > MAX_ITEM
  ) {
    return `Maksimal ${MAX_ITEM} bakso per pesanan.`;
  }
  if (totalUnits() + bowls * (1 + addonPerBowl) > MAX_UNITS) {
    return `Maksimal ${MAX_UNITS} item per pesanan.`;
  }
  return null;
}

export function setMenu(nextMenu, options = {}) {
  menu = nextMenu;
  if (options.renderCart !== false) render();
}

export function initCart() {
  const drawer = document.getElementById('cart-drawer');
  if (!drawer) return;

  drawer.addEventListener('close', () => {
    document.body.classList.remove('drawer-open');
    stopPayTimer();
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  });

  document.getElementById('cart-close')?.addEventListener('click', closeCart);
  document.getElementById('cart-bar')?.addEventListener('click', () => openCart(1));
  document.getElementById('cart-next')?.addEventListener('click', () => {
    if (cart.length === 0) return;
    currentStep = 2;
    render();
  });
  document.getElementById('cart-add-more')?.addEventListener('click', () => {
    closeCart();
    document
      .getElementById('menu')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  document.getElementById('checkout-back')?.addEventListener('click', () => {
    currentStep = 1;
    render();
  });
  document.getElementById('checkout-form')?.addEventListener('submit', startPayment);
  document.getElementById('pay-back')?.addEventListener('click', () => {
    currentStep = 2;
    render();
  });
  document.getElementById('pay-submit')?.addEventListener('click', finishOrder);
  document.getElementById('order-note')?.addEventListener('input', (event) => {
    const count = document.getElementById('note-count');
    if (count) count.textContent = `${event.target.value.length}/120`;
  });
  document.getElementById('order-again')?.addEventListener('click', () => {
    closeCart();
    currentStep = 1;
    orderDone = false;
    resetPayLock();
    window.scrollTo({ top: document.getElementById('menu')?.offsetTop || 0, behavior: 'smooth' });
  });

  document.getElementById('copy-message')?.addEventListener('click', async () => {
    const preview = document.getElementById('message-preview');
    const ok = await copyText(lastMessage);
    if (ok) {
      toast('Pesan disalin. Tempel di WhatsApp.');
    } else {
      selectText(preview);
      toast('Teks sudah dipilih. Salin manual.');
    }
  });

  document.getElementById('open-wa')?.addEventListener('click', (event) => {
    if (!menu || !menu.config.waConfigured) {
      event.preventDefault();
      toast('WhatsApp warung belum siap. Salin pesan dan kirim manual.');
    }
  });

  const lines = document.getElementById('cart-lines');
  lines?.addEventListener('click', onLineClick);
  lines?.addEventListener('change', onLineChange);
  lines?.addEventListener('input', onLineInput);

  render();
}

function onLineClick(event) {
  const button = event.target.closest('[data-act]');
  if (!button) return;
  const holder = button.closest('[data-uid]');
  if (!holder) return;
  const line = cart.find((entry) => entry.uid === holder.dataset.uid);
  if (!line) return;

  const action = button.dataset.act;
  if (action === 'remove') {
    cart = cart.filter((entry) => entry.uid !== line.uid);
    saveCart();
    render();
    toast('Menu dihapus dari keranjang.');
    return;
  }

  if (action === 'qty-plus') {
    const addon = line.addons.bakso || 0;
    const problem = canAddBowls(line, 1, addon);
    if (problem) return toast(problem);
    line.qty += 1;
    saveCart();
    render();
    return;
  }

  if (action === 'qty-minus') {
    if (line.qty <= 1) {
      cart = cart.filter((entry) => entry.uid !== line.uid);
    } else {
      line.qty -= 1;
    }
    saveCart();
    render();
    return;
  }

  if (action === 'addon-plus') {
    const addon = baksoItem();
    if (!addon || !addon.available) return toast('Bakso habis.');
    const portions = line.addons.bakso || 0;
    if (portions >= MAX_LINE) return toast(`Maksimal ${MAX_LINE} bakso per porsi.`);
    if (baksoPortions() + line.qty > MAX_ITEM) {
      return toast(`Maksimal ${MAX_ITEM} bakso per pesanan.`);
    }
    if (totalUnits() + line.qty > MAX_UNITS) {
      return toast(`Maksimal ${MAX_UNITS} item per pesanan.`);
    }
    line.addons.bakso = portions + 1;
    saveCart();
    render();
    return;
  }

  if (action === 'addon-minus') {
    const portions = line.addons.bakso || 0;
    if (portions <= 1) {
      delete line.addons.bakso;
    } else {
      line.addons.bakso = portions - 1;
    }
    saveCart();
    render();
  }
}

function onLineChange(event) {
  const input = event.target.closest('[data-opt="sayur"]');
  if (!input) return;
  const holder = input.closest('[data-uid]');
  const line = cart.find((entry) => entry.uid === holder?.dataset.uid);
  if (!line) return;
  line.sayur = input.checked;
  saveCart();
  render();
}

function onLineInput(event) {
  const input = event.target.closest('[data-opt="note"]');
  if (!input) return;
  const holder = input.closest('[data-uid]');
  const line = cart.find((entry) => entry.uid === holder?.dataset.uid);
  if (!line) return;
  line.note = input.value.slice(0, 100);
  saveCart();
  const counter = holder.querySelector('[data-counter]');
  if (counter) counter.textContent = `${line.note.length}/100`;
}

export function addItem(itemId) {
  if (!menu) return toast('Menu belum dimuat. Coba lagi.');
  const item = findItem(itemId);
  if (!item) return toast('Menu tidak ditemukan. Muat ulang halaman.');
  if (!menu.meta.openForOrders) return toast('Warung sedang tutup.');
  if (!item.available) return toast('Menu ini habis.');
  if (item.isAddon) {
    return toast('Bakso ditambahkan ke porsi mie. Atur di keranjang.');
  }

  if (isPerBowl(item)) {
    const line = {
      uid: newUid(),
      itemId: item.id,
      qty: 1,
      sayur: sayurAvailable(item),
      addons: {},
      note: ''
    };
    const problem = canAddBowls(line, 1, 0);
    if (problem) return toast(problem);
    cart.push(line);
    saveCart();
    render();
    openCart(1);
    return;
  }

  const existing = cart.find((line) => line.itemId === item.id);
  if (existing) {
    const problem = canAddBowls(existing, 1, 0);
    if (problem) return toast(problem);
    existing.qty += 1;
  } else {
    const line = {
      uid: newUid(),
      itemId: item.id,
      qty: 1,
      sayur: false,
      addons: {},
      note: ''
    };
    const problem = canAddBowls(line, 1, 0);
    if (problem) return toast(problem);
    cart.push(line);
  }
  saveCart();
  render();
  toast(`${item.name} ditambahkan.`, {
    actionLabel: 'Lihat',
    onAction: () => openCart(1)
  });
}

export function openCart(step = 1) {
  const drawer = document.getElementById('cart-drawer');
  if (!drawer) return;
  if (step === 1 && orderDone) {
    orderDone = false;
    resetPayLock();
  }
  currentStep = step;
  render();
  if (!drawer.open) {
    lastFocused = document.activeElement;
    drawer.showModal();
    drawer.focus();
    document.body.classList.add('drawer-open');
  }
  if (step === 2) document.getElementById('name')?.focus();
  if (step === 3) document.getElementById('pay-title')?.focus();
  if (step === 4) document.getElementById('confirm-code')?.focus();
}

export function closeCart() {
  const drawer = document.getElementById('cart-drawer');
  if (drawer?.open) drawer.close();
}

function render() {
  if (!menu) return;
  if (cart.length === 0 && (currentStep === 2 || currentStep === 3)) currentStep = 1;
  renderBar();
  renderLines();
  renderSummary();
  renderPickup();
  renderPayment();
  showStep(currentStep);
}

function renderBar() {
  const bar = document.getElementById('cart-bar');
  if (!bar) return;
  const count = totalUnits();
  bar.hidden = count === 0;
  const countNode = document.getElementById('cart-bar-count');
  const totalNode = document.getElementById('cart-bar-total');
  if (countNode) countNode.textContent = `${count} item`;
  if (totalNode) totalNode.textContent = Rp(cartTotal());
}

function renderLines() {
  const holder = document.getElementById('cart-lines');
  const empty = document.getElementById('cart-empty');
  if (!holder || !empty) return;

  clear(holder);
  empty.hidden = cart.length > 0;
  holder.hidden = cart.length === 0;
  document.getElementById('cart-next').disabled = cart.length === 0;

  for (const line of cart) {
    const item = findItem(line.itemId);
    const card = el('div', 'cart-line');
    card.dataset.uid = line.uid;
    if (!item) card.classList.add('is-unavailable');

    const top = el('div', 'cart-line-top');
    const info = el('div', 'cart-line-info');
    info.appendChild(el('h3', 'cart-line-name', item ? item.name : 'Menu tidak tersedia'));
    info.appendChild(
      el(
        'p',
        'cart-line-price',
        item ? `${Rp(lineTotal(line))}` : 'Hapus baris ini'
      )
    );
    top.appendChild(info);

    const stepper = el('div', 'stepper');
    const minus = makeButton('−', 'qty-minus', 'Kurangi porsi');
    minus.disabled = line.qty <= 1;
    stepper.appendChild(minus);
    stepper.appendChild(el('span', 'stepper-value', String(line.qty)));
    stepper.appendChild(makeButton('+', 'qty-plus', 'Tambah porsi'));
    top.appendChild(stepper);
    card.appendChild(top);

    if (item) {
      if (isPerBowl(item)) {
        const options = el('div', 'cart-options');

        const sayurLabel = el('label', 'check-row');
        const sayurInput = document.createElement('input');
        sayurInput.type = 'checkbox';
        sayurInput.checked = line.sayur && sayurAvailable(item);
        sayurInput.dataset.opt = 'sayur';
        sayurInput.disabled = !sayurAvailable(item);
        sayurLabel.appendChild(sayurInput);
        sayurLabel.appendChild(
          el('span', '', sayurAvailable(item) ? 'Pakai sayur' : 'Sayur habis')
        );
        options.appendChild(sayurLabel);

        const addon = baksoItem();
        const addonRow = el('div', 'addon-row');
        const addonInfo = el('div', 'addon-info');
        addonInfo.appendChild(el('span', 'addon-name', 'Bakso'));
        addonInfo.appendChild(
          el(
            'span',
            'addon-price',
            addon && addon.available
              ? `+${Rp(addon.price)} per porsi`
              : 'Bakso habis'
          )
        );
        addonRow.appendChild(addonInfo);

        const addonStepper = el('div', 'stepper stepper-small');
        const minus = makeButton('−', 'addon-minus', 'Kurangi bakso');
        minus.disabled = !addon || !addon.available || !(line.addons.bakso > 0);
        const plus = makeButton('+', 'addon-plus', 'Tambah bakso');
        plus.disabled = !addon || !addon.available;
        addonStepper.appendChild(minus);
        addonStepper.appendChild(el('span', 'stepper-value', String(line.addons.bakso || 0)));
        addonStepper.appendChild(plus);
        addonRow.appendChild(addonStepper);
        options.appendChild(addonRow);

        const noteLabel = el('label', 'note-row');
        noteLabel.appendChild(el('span', 'note-label', 'Catatan porsi'));
        const note = document.createElement('input');
        note.type = 'text';
        note.maxLength = 100;
        note.value = line.note;
        note.placeholder = 'Contoh: kuah agak banyak';
        note.dataset.opt = 'note';
        noteLabel.appendChild(note);
        noteLabel.appendChild(el('span', 'note-counter', `${line.note.length}/100`)).dataset.counter = '';
        options.appendChild(noteLabel);

        card.appendChild(options);
      }

      const remove = el('button', 'cart-remove', 'Hapus');
      remove.type = 'button';
      remove.dataset.act = 'remove';
      card.appendChild(remove);
    }

    holder.appendChild(card);
  }
}

function makeButton(text, action, label) {
  const button = el('button', 'stepper-button', text);
  button.type = 'button';
  button.dataset.act = action;
  button.setAttribute('aria-label', label);
  return button;
}

function renderSummary() {
  const count = totalUnits();
  const total = Rp(cartTotal());
  const summary = document.getElementById('cart-summary');
  if (summary) summary.textContent = `${count} item · ${total}`;
  const checkout = document.getElementById('checkout-summary');
  if (checkout) checkout.textContent = `${count} item · ${total}`;
}

function showStep(step) {
  for (const number of [1, 2, 3, 4]) {
    const node = document.getElementById(`cart-step-${number}`);
    if (node) node.hidden = number !== step;
  }
  // The countdown pauses with the step; it resumes from where it stopped.
  if (step !== 3) stopPayTimer();
  const title = document.getElementById('drawer-title');
  if (title) {
    title.textContent =
      step === 1
        ? 'Pesananmu'
        : step === 2
          ? 'Lengkapi pesanan'
          : step === 3
            ? 'Bayar dulu'
            : 'Kirim pesanan';
  }
  if (step === 2) {
    window.setTimeout(() => document.getElementById('name')?.focus(), 30);
  }
  if (step === 3) {
    window.setTimeout(() => document.getElementById('pay-title')?.focus(), 30);
  }
  if (step === 4) {
    window.setTimeout(() => document.getElementById('confirm-code')?.focus(), 30);
  }
}

function clearAlert() {
  const alert = document.getElementById('checkout-alert');
  if (alert) {
    clear(alert);
    alert.hidden = true;
  }
}

function showBlock(title, detail, options = {}) {
  const alert = document.getElementById('checkout-alert');
  if (!alert) return;
  clear(alert);
  alert.hidden = false;
  alert.appendChild(el('h3', 'alert-title', title));
  if (detail) alert.appendChild(el('p', 'alert-text', detail));

  if (options.names && options.names.length) {
    const list = el('ul', 'alert-list');
    for (const name of options.names) list.appendChild(el('li', '', name));
    alert.appendChild(list);
  }

  if (options.actionLabel && typeof options.onAction === 'function') {
    const button = el('button', 'btn btn-secondary btn-md', options.actionLabel);
    button.type = 'button';
    button.addEventListener('click', options.onAction);
    alert.appendChild(button);
  }

  if (options.tanya) {
    if (menu?.config.waConfigured) {
      const link = el('a', 'btn btn-ghost btn-md', 'Tanya warung');
      link.href = waLink('Halo, Bu. Warung masih buka? Saya mau pesan.');
      link.target = '_blank';
      link.rel = 'noopener';
      alert.appendChild(link);
    } else {
      alert.appendChild(el('p', 'alert-hint', 'WhatsApp warung belum siap.'));
    }
  }

  alert.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

function waLink(message) {
  const number = menu?.config.waNumber || '';
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function renderPickup() {
  if (!menu) return;
  const config = menu.config || {};
  const address = document.getElementById('pickup-address');
  const maps = document.getElementById('pickup-maps');

  if (address) {
    if (config.stallAddressConfigured && config.stallAddress) {
      address.textContent = config.stallAddress;
      address.hidden = false;
    } else {
      address.hidden = true;
    }
  }

  if (maps) {
    if (config.mapsConfigured && config.mapsUrl) {
      maps.href = config.mapsUrl;
      maps.hidden = false;
    } else {
      maps.hidden = true;
    }
  }
}

function renderPayment() {
  if (!menu || currentStep !== 3) return;
  const total = document.getElementById('pay-total');
  if (total) total.textContent = Rp(cartTotal());
  const url = menu.config && menu.config.qrisUrl;
  renderQris(url);
  // Without a QRIS there is nothing to wait for: the warung sends it later.
  if (!url) payLocked = false;
  startPayLock();
  syncPayButton();
}

function renderQris(url) {
  const image = document.getElementById('drawer-qris-image');
  const missing = document.getElementById('drawer-qris-missing');
  const save = document.getElementById('drawer-qris-save');
  const title = document.getElementById('pay-title');
  const lead = document.getElementById('pay-lead');
  if (!image || !missing || !save) return;

  if (title) title.textContent = url ? 'Bayar pakai QRIS' : 'Bayar di warung';
  if (lead) {
    lead.textContent = url
      ? 'Pindai QRIS di bawah, bayar sesuai total, lalu simpan bukti bayarnya.'
      : 'Pesanan tetap bisa dikirim. Warung membalas dengan QRIS dan total akhirnya.';
  }

  if (!url) {
    qrisSrc = null;
    image.hidden = true;
    image.removeAttribute('src');
    save.hidden = true;
    missing.hidden = false;
    return;
  }

  save.href = url;
  if (qrisSrc === url) return;
  qrisSrc = url;
  image.hidden = true;
  missing.hidden = true;
  save.hidden = true;
  image.addEventListener('load', () => {
    image.hidden = false;
    save.hidden = false;
  });
  image.addEventListener('error', () => {
    image.hidden = true;
    save.hidden = true;
    missing.hidden = false;
  });
  image.src = url;
}

function startPayLock() {
  if (!payLocked || payTimer !== null) return;
  if (!(menu && menu.config && menu.config.qrisUrl)) return;
  payTimer = window.setInterval(() => {
    payRemaining -= 1;
    if (payRemaining <= 0) {
      payRemaining = 0;
      payLocked = false;
      stopPayTimer();
      const note = document.getElementById('pay-unlock-note');
      if (note) note.textContent = 'Tombol lanjut sudah bisa dipakai.';
    }
    syncPayButton();
  }, 1000);
}

function stopPayTimer() {
  if (payTimer !== null) {
    window.clearInterval(payTimer);
    payTimer = null;
  }
}

function resetPayLock() {
  stopPayTimer();
  payLocked = true;
  payRemaining = PAY_LOCK_SECONDS;
  const note = document.getElementById('pay-unlock-note');
  if (note) note.textContent = '';
  syncPayButton();
}

function syncPayButton() {
  const button = document.getElementById('pay-submit');
  if (!button) return;
  const waiting = payLocked && Boolean(menu && menu.config && menu.config.qrisUrl);
  button.disabled = waiting;
  button.textContent = waiting ? `Tunggu ${payRemaining} detik` : 'Lanjut ke WhatsApp';
}

function readForm() {
  const nameInput = document.getElementById('name');
  if (!nameInput) return null;
  const name = nameInput.value.trim();
  const nameError = document.getElementById('name-error');
  const noteInput = document.getElementById('order-note');
  const note = noteInput ? noteInput.value.trim() : '';

  nameInput.setAttribute('aria-invalid', 'false');
  if (nameError) nameError.textContent = '';

  if (!/^[\p{L}][\p{L}' .-]{1,19}$/u.test(name)) {
    nameInput.setAttribute('aria-invalid', 'true');
    if (nameError) nameError.textContent = 'Nama 2–20 karakter, tanpa angka.';
    nameInput.focus();
    return null;
  }

  return { name, note: note.slice(0, 120) };
}

async function startPayment(event) {
  event.preventDefault();
  if (submitting) return;
  clearAlert();

  const form = readForm();
  if (!form) return;

  const submit = document.getElementById('checkout-submit');
  submitting = true;
  setBusy(submit, true, 'Mengecek menu…');

  try {
    if (!(await refreshMenu())) return;
    pendingForm = form;
    currentStep = 3;
    render();
  } finally {
    submitting = false;
    setBusy(submit, false);
  }
}

async function refreshMenu() {
  let fresh;
  try {
    fresh = await fetchJson('/api/v1/menu');
  } catch {
    showBlock(
      'Menu gagal dimuat',
      'Periksa koneksi lalu coba lagi. Pesananmu masih tersimpan.'
    );
    return false;
  }

  setMenu(fresh);

  if (!fresh.store.isOpen) {
    showBlock(
      'Warung sedang tutup',
      fresh.store.reopenEstimate
        ? `Buka lagi: ${fresh.store.reopenEstimate}`
        : 'Menu tetap bisa dilihat. Coba lagi saat warung buka.',
      { tanya: true }
    );
    return false;
  }

  if (!fresh.meta.openForOrders) {
    showBlock(
      'Semua menu habis',
      'Coba lagi nanti atau tanya warung.',
      { tanya: true }
    );
    return false;
  }

  const unavailable = [];
  const addonIssues = [];
  let sayurChanged = false;
  let addonChanged = false;

  for (const line of cart) {
    const item = findItem(line.itemId);
    // Add-on items are never standalone lines; a crafted stored cart must
    // not turn bakso into its own order line.
    if (!item || !item.available || item.isAddon) {
      unavailable.push(item ? item.name : 'Menu yang sudah tidak ada');
      continue;
    }
    if ((line.addons.bakso || 0) > 0 && !isPerBowl(item)) {
      delete line.addons.bakso;
      addonChanged = true;
    }
    const addon = baksoItem();
    if ((line.addons.bakso || 0) > 0 && (!addon || !addon.available)) {
      addonIssues.push(item.name);
    }
    if (line.sayur && !sayurAvailable(item)) {
      line.sayur = false;
      sayurChanged = true;
    }
  }

  if (sayurChanged) {
    saveCart();
    render();
    toast('Sayur habis, jadi porsinya tanpa sayur.');
  }

  if (addonChanged) {
    saveCart();
    render();
    toast('Bakso hanya bisa ditambah ke mie. Tambahan di menu lain sudah dihapus.');
  }

  if (unavailable.length || addonIssues.length) {
    const names = [...unavailable, ...addonIssues.map((name) => `${name} (bakso habis)`)];
    showBlock(
      'Ada menu yang baru habis',
      'Menu yang habis akan dihapus dari keranjang. Cek lagi sebelum kirim.',
      {
        names,
        actionLabel: 'Hapus yang habis',
        onAction: () => {
          cart = cart.filter((line) => {
            const item = findItem(line.itemId);
            return item && item.available && !item.isAddon;
          });
          const addon = baksoItem();
          for (const line of cart) {
            if ((line.addons.bakso || 0) > 0 && (!addon || !addon.available)) {
              delete line.addons.bakso;
            }
          }
          saveCart();
          render();
          clearAlert();
          toast('Menu yang habis sudah dihapus dari keranjang.');
        }
      }
    );
    return false;
  }

  if (totalUnits() > MAX_UNITS) {
    showBlock('Pesanan melebihi 20 item', 'Kurangi dulu sebelum kirim.');
    return false;
  }
  for (const line of cart) {
    if (itemQty(line.itemId) > MAX_ITEM) {
      showBlock('Ada menu yang melebihi 10 porsi', 'Kurangi dulu sebelum kirim.');
      return false;
    }
  }

  return true;
}

function finishOrder() {
  if (submitting || !pendingForm) return;
  // The button is disabled while the lock runs; this guards a programmatic click.
  if (payLocked && menu && menu.config && menu.config.qrisUrl) return;

  const ticket = buildTicket(pendingForm);
  lastMessage = buildMessage(ticket);
  ticket.message = lastMessage;
  storageSet(TICKET_KEY, ticket, true);
  pendingForm = null;

  cart = [];
  saveCart();
  orderDone = true;
  currentStep = 4;
  render();
  fillConfirmation(ticket);

  const noteInput = document.getElementById('order-note');
  const noteCount = document.getElementById('note-count');
  if (noteInput) noteInput.value = '';
  if (noteCount) noteCount.textContent = '0/120';
  document.getElementById('confirm-code')?.focus();
}

function buildTicket(form) {
  const lines = cart.map((line) => {
    const item = findItem(line.itemId);
    const addon = baksoItem();
    const portions = line.addons.bakso || 0;
    const baseTotal = item.price * line.qty;
    const addonTotal = addon ? addon.price * portions * line.qty : 0;
    return {
      itemId: item.id,
      name: item.name,
      qty: line.qty,
      sayur: isPerBowl(item) ? line.sayur : null,
      addonName: portions > 0 && addon ? addon.name : null,
      addonPortions: portions,
      addonTotal,
      baseTotal,
      lineTotal: baseTotal + addonTotal,
      note: line.note.trim()
    };
  });

  const estimatedTotal = lines.reduce((total, line) => total + line.lineTotal, 0);

  return {
    code: randomCode(),
    name: form.name,
    type: 'pickup',
    typeLabel: 'Pick up di warung',
    orderNote: form.note,
    lines,
    estimatedTotal,
    createdAt: new Date().toISOString(),
    config: {
      stallName: menu.config.stallName,
      waNumber: menu.config.waNumber,
      waConfigured: menu.config.waConfigured,
      stallAddress: menu.config.stallAddress,
      stallAddressConfigured: menu.config.stallAddressConfigured,
      mapsUrl: menu.config.mapsUrl,
      mapsConfigured: menu.config.mapsConfigured
    }
  };
}

function buildMessage(ticket) {
  const lines = [];
  lines.push(`Halo, Bu. Saya mau pesan di ${ticket.config.stallName}.`);
  lines.push('');
  lines.push(`Kode: #${ticket.code}`);
  lines.push(`Nama: ${ticket.name}`);
  lines.push('Ambil: di warung');
  lines.push('');
  lines.push('Pesanan:');

  ticket.lines.forEach((line, index) => {
    lines.push(`${index + 1}. ${line.name} x${line.qty} = ${Rp(line.baseTotal)}`);
    if (line.sayur !== null) {
      lines.push(`   Sayur: ${line.sayur ? 'pakai' : 'tanpa'}`);
    }
    if (line.addonPortions > 0 && line.addonName) {
      const perBowl = line.qty > 1 ? ` (${line.addonPortions} per porsi)` : '';
      lines.push(
        `   Tambahan: ${line.addonName} x${line.addonPortions * line.qty} = ${Rp(line.addonTotal)}${perBowl}`
      );
    }
    if (line.note) lines.push(`   Catatan: ${line.note}`);
  });

  if (ticket.orderNote) {
    lines.push('');
    lines.push(`Catatan pesanan: ${ticket.orderNote}`);
  }

  lines.push('');
  lines.push(`Perkiraan total: ${Rp(ticket.estimatedTotal)}`);
  lines.push('');
  lines.push('Sudah saya bayar lewat QRIS. Bukti bayarnya saya kirim di chat ini.');
  lines.push('Tolong cek stok dan total akhirnya. Terima kasih.');

  return lines.join('\n');
}

function fillConfirmation(ticket) {
  const code = document.getElementById('confirm-code');
  if (code) code.textContent = `#${ticket.code}`;

  const preview = document.getElementById('message-preview');
  if (preview) preview.textContent = lastMessage;

  const open = document.getElementById('open-wa');
  const hint = document.getElementById('wa-hint');
  if (open) {
    open.className = 'btn btn-primary btn-lg btn-block';
    open.textContent = 'Kirim ke WhatsApp';
    if (ticket.config.waConfigured) {
      open.href = `https://wa.me/${ticket.config.waNumber}?text=${encodeURIComponent(lastMessage)}`;
      open.classList.remove('is-disabled');
      open.removeAttribute('aria-disabled');
      open.target = '_blank';
      open.rel = 'noopener';
    } else {
      open.href = '#';
      open.classList.add('is-disabled');
      open.setAttribute('aria-disabled', 'true');
    }
  }

  if (hint) {
    hint.hidden = false;
    hint.textContent = !ticket.config.waConfigured
      ? 'WhatsApp warung belum siap. Salin pesan dan kirim manual.'
      : 'Pesanan belum masuk ke warung sampai kamu tekan Kirim. Lampirkan bukti bayarnya di WhatsApp.';
  }

  const ticketLink = document.getElementById('ticket-link');
  if (ticketLink) ticketLink.href = '/tiket';
}
