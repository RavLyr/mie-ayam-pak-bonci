// Shared browser helpers: formatting, DOM, storage, fetch, and toasts.

export function Rp(value) {
  const rounded = Math.round(Number(value) || 0);
  return 'Rp' + String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function timeAgo(iso) {
  if (!iso) return '';
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return '';
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 45) return 'tadi';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} hari lalu`;
  return formatDate(iso);
}

export function formatDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function actorLabel(actor) {
  if (actor === 'admin') return 'admin';
  if (actor === 'schedule') return 'jadwal';
  if (actor === 'bot') return 'bot';
  return 'sistem';
}

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

// Swap the PB monogram for the operator's uploaded logo. Same-origin only,
// so the CSP needs no change; the monogram stays when no logo is set.
export function applyBrandLogo(url) {
  if (typeof url !== 'string' || !url) return;
  for (const mark of document.querySelectorAll('.brand-mark')) {
    if (mark.dataset.logo === url) continue;
    mark.dataset.logo = url;
    const img = document.createElement('img');
    img.className = 'brand-mark-img';
    img.alt = '';
    img.src = url;
    mark.replaceChildren(img);
    mark.classList.add('has-image');
  }
}

export function storageGet(key, fallback, session = false) {
  try {
    const store = session ? sessionStorage : localStorage;
    const raw = store.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function storageSet(key, value, session = false) {
  try {
    const store = session ? sessionStorage : localStorage;
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function storageRemove(key, session = false) {
  try {
    const store = session ? sessionStorage : localStorage;
    store.removeItem(key);
  } catch {
    // Storage can be blocked; the app still works for this session.
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function randomCode() {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return code;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function selectText(node) {
  try {
    const range = document.createRange();
    range.selectNodeContents(node);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return true;
  } catch {
    return false;
  }
}

export async function fetchJson(url, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(url, { ...options, headers });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const problem = new Error(
      data && data.error && data.error.message
        ? data.error.message
        : 'Ada masalah. Coba lagi.'
    );
    problem.status = response.status;
    problem.code = data && data.error ? data.error.code : 'error';
    throw problem;
  }
  return data;
}

export function toast(message, options = {}) {
  let region = document.getElementById('toast-region');
  if (!region) {
    region = el('div', 'toast-region');
    region.id = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.appendChild(region);
  }

  const node = el('div', 'toast');
  const text = el('span', 'toast-text', message);
  node.appendChild(text);

  if (options.actionLabel && typeof options.onAction === 'function') {
    const action = el('button', 'toast-action', options.actionLabel);
    action.type = 'button';
    action.addEventListener('click', () => {
      node.remove();
      options.onAction();
    });
    node.appendChild(action);
  }

  region.appendChild(node);
  const timer = window.setTimeout(() => node.remove(), options.duration ?? 5000);
  node.addEventListener('click', (event) => {
    if (event.target === node) {
      window.clearTimeout(timer);
      node.remove();
    }
  });
  return node;
}

export function setBusy(button, busy, busyText = 'Menyimpan…') {
  if (!button) return;
  if (busy) {
    button.dataset.idleText = button.textContent;
    button.textContent = busyText;
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
  } else {
    if (button.dataset.idleText) button.textContent = button.dataset.idleText;
    button.disabled = false;
    button.removeAttribute('aria-busy');
  }
}

export function onReady(callback) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', callback, { once: true });
  } else {
    callback();
  }
}
