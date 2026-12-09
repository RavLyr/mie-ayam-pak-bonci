// Customer page: status, menu rendering, and wiring to the cart.

import { addItem, initCart, setMenu } from './cart.js';
import {
  Rp,
  applyBrandLogo,
  clear,
  el,
  fetchJson,
  timeAgo,
  toast
} from './util.js';

const GROUPS = [
  { key: 'menu', title: 'Mie', note: 'Pilih mie, atur sayur, tambah bakso.' },
  { key: 'tambahan', title: 'Tambahan', note: 'Lauk dan pelengkap.' },
  { key: 'minuman', title: 'Minuman', note: 'Dingin atau hangat.' }
];

const REFRESH_MS = 60000;

let currentMenu = null;
let lastGroups = '';
let refreshing = false;

initCart();
initHeroPhoto();
document.getElementById('menu-retry')?.addEventListener('click', () => load());
document.getElementById('menu-groups')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-add]');
  if (!button) return;
  addItem(button.dataset.add);
});

load();
startRefresh();

async function load({ background = false } = {}) {
  if (refreshing) return;
  if (background && document.visibilityState !== 'visible') return;

  refreshing = true;
  const loading = document.getElementById('menu-loading');
  const failure = document.getElementById('menu-error');
  if (!background) {
    if (loading) loading.hidden = false;
    if (failure) failure.hidden = true;
  }

  try {
    const data = await fetchJson('/api/v1/menu');
    const groups = groupsSignature(data);
    const groupsChanged = groups !== lastGroups;
    lastGroups = groups;

    currentMenu = data;
    applyBrandLogo(data.config.logoUrl);
    applyHeroPhoto(data.config.heroUrl);
    setMenu(data, { renderCart: !isCartOpen() });
    render(data, { groups: groupsChanged });
    if (loading) loading.hidden = true;
    if (failure) failure.hidden = true;
  } catch (problem) {
    if (!background) {
      if (loading) loading.hidden = true;
      if (failure) failure.hidden = false;
      const text = document.getElementById('menu-error-text');
      if (text) {
        text.textContent = problem.status
          ? 'Menu gagal dimuat. Coba lagi.'
          : 'Tidak tersambung. Periksa koneksi lalu coba lagi.';
      }
      const pill = document.getElementById('header-status');
      if (pill) {
        clear(pill);
        pill.className = 'status-pill is-unknown';
        pill.appendChild(el('span', 'status-dot'));
        pill.appendChild(el('span', 'status-text', 'Gagal'));
      }
    }
  } finally {
    refreshing = false;
  }
}

function startRefresh() {
  window.setInterval(() => load({ background: true }), REFRESH_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') load({ background: true });
  });
  window.addEventListener('online', () => load({ background: true }));
}

function isCartOpen() {
  return Boolean(document.getElementById('cart-drawer')?.open);
}

function groupsSignature(menu) {
  return JSON.stringify({
    open: menu.store.isOpen,
    items: menu.items.map((item) => [
      item.id,
      item.name,
      item.description,
      item.price,
      item.category,
      item.isAddon,
      item.imageUrl,
      item.available,
      item.components.map((component) => [
        component.id,
        component.optional,
        component.available
      ])
    ])
  });
}

function render(menu, { groups = true } = {}) {
  renderStatus(menu);
  renderInfo(menu);
  renderClosure(menu);
  renderMenuStatus(menu);
  if (groups) renderGroups(menu);
  renderFooter(menu);
  wireWhatsApp(menu);
}

// "Lainnya" is an admin category, not a customer-facing reason. When the
// operator picks it, the note is the reason; otherwise the chip is the reason
// and the note adds detail.
function closureReasonText(store) {
  const reason = (store.closureReason || '').trim();
  const note = (store.closureNote || '').trim();
  if (!reason) return '';
  if (reason === 'Lainnya') return note;
  return note ? `${reason} · ${note}` : reason;
}

function renderStatus(menu) {
  const open = menu.store.isOpen;
  const pill = document.getElementById('header-status');
  if (pill) {
    clear(pill);
    pill.className = `status-pill ${open ? 'is-open' : 'is-closed'}`;
    pill.appendChild(el('span', 'status-dot'));
    pill.appendChild(el('span', 'status-text', open ? 'Buka' : 'Tutup'));
  }

  const line = document.getElementById('hero-status');
  if (line) {
    if (open) {
      const updated = menu.store.updatedAt
        ? `Diperbarui ${timeAgo(menu.store.updatedAt)}`
        : 'Baru saja diperbarui';
      line.textContent = `Buka sekarang · ${updated}`;
      line.className = 'hero-status is-open';
    } else {
      const reason = closureReasonText(menu.store);
      line.textContent = reason ? `Tutup · ${reason}` : 'Tutup';
      line.className = 'hero-status is-closed';
    }
  }

  const reopen = document.getElementById('hero-reopen');
  if (reopen) {
    const estimate = (menu.store.reopenEstimate || '').trim();
    if (!open && estimate) {
      reopen.textContent = `Buka lagi: ${estimate}`;
      reopen.hidden = false;
    } else {
      reopen.textContent = '';
      reopen.hidden = true;
    }
  }
}

function renderInfo(menu) {
  const banner = document.getElementById('info-banner');
  const text = document.getElementById('info-text');
  if (!banner || !text) return;
  if (menu.store.info) {
    text.textContent = menu.store.info;
    banner.hidden = false;
  } else {
    banner.hidden = true;
  }
}

function renderClosure(menu) {
  const panel = document.getElementById('closure-panel');
  if (!panel) return;
  if (menu.store.isOpen) {
    panel.hidden = true;
    return;
  }

  panel.hidden = false;
  const title = document.getElementById('closure-title');
  const detail = document.getElementById('closure-detail');
  const reopen = document.getElementById('closure-reopen');
  const meta = document.getElementById('closure-meta');

  if (title) title.textContent = 'Warung sedang tutup';

  if (detail) {
    detail.textContent =
      closureReasonText(menu.store) ||
      'Belum ada keterangan. Coba tanya warung.';
  }

  const estimate = (menu.store.reopenEstimate || '').trim();
  if (reopen) {
    reopen.textContent = estimate ? `Buka lagi: ${estimate}` : '';
    reopen.hidden = !estimate;
  }

  if (meta) {
    const parts = [];
    if (menu.store.updatedAt) {
      parts.push(`Diperbarui ${timeAgo(menu.store.updatedAt)}`);
    }
    meta.textContent = parts.join(' · ');
    meta.hidden = parts.length === 0;
  }
}

function renderMenuStatus(menu) {
  const status = document.getElementById('menu-status');
  if (!status) return;

  clear(status);
  if (menu.meta.allSoldOut) {
    status.hidden = false;
    status.className = 'menu-status is-warning';
    status.appendChild(el('strong', '', 'Semua menu habis'));
    status.appendChild(el('span', '', 'Coba lagi nanti atau tanya warung.'));
    return;
  }

  if (!menu.store.isOpen) {
    status.hidden = false;
    status.className = 'menu-status is-neutral';
    status.appendChild(el('strong', '', 'Warung tutup'));
    status.appendChild(el('span', '', 'Menu tetap bisa dilihat. Bisa pesan lagi saat warung buka.'));
    return;
  }

  status.hidden = true;
}

function renderGroups(menu) {
  const holder = document.getElementById('menu-groups');
  if (!holder) return;
  clear(holder);

  if (!menu.items.length) {
    holder.appendChild(
      el('p', 'menu-empty', 'Menu belum tersedia. Coba lagi nanti.')
    );
    return;
  }

  for (const group of GROUPS) {
    const items = menu.items.filter((item) => item.category === group.key);
    if (!items.length) continue;

    const section = el('section', `menu-group menu-group-${group.key}`);
    const head = el('div', 'menu-group-head');
    head.appendChild(el('h3', 'menu-group-title', group.title));
    head.appendChild(el('p', 'menu-group-note', group.note));
    section.appendChild(head);

    const grid = el('div', `menu-grid menu-grid-${group.key}`);
    for (const item of items) {
      grid.appendChild(renderCard(item, menu));
    }
    section.appendChild(grid);
    if (!menu.store.isOpen) {
      section.appendChild(
        el(
          'p',
          'menu-group-note menu-group-closed',
          'Bisa pesan lagi saat warung buka.'
        )
      );
    }
    holder.appendChild(section);
  }
}

function renderCard(item, menu) {
  const card = el('article', 'menu-card');
  if (!item.available) card.classList.add('is-soldout');
  if (item.isAddon) card.classList.add('is-addon');
  if (item.imageUrl) card.classList.add('has-image');

  if (item.imageUrl) {
    const thumb = el('div', 'menu-thumb');
    const img = document.createElement('img');
    img.src = item.imageUrl;
    img.alt = item.name;
    img.width = 480;
    img.height = 623;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
      if (img.dataset.fallback) return;
      img.dataset.fallback = '1';
      thumb.classList.add('is-fallback');
      img.src = '/assets/bowl.svg';
    }, { once: true });
    thumb.appendChild(img);
    card.appendChild(thumb);
  }

  const body = el('div', 'menu-card-body');

  const head = el('div', 'menu-card-head');
  head.appendChild(el('h4', 'menu-card-name', item.name));
  body.appendChild(head);

  if (item.description) {
    body.appendChild(el('p', 'menu-card-desc', item.description));
  }

  // Sold out is carried once, by the disabled button. A second "Habis"
  // label on the same card reads like a bug at small widths.
  if (item.available && item.isAddon) {
    const badge = el('span', 'badge badge-addon', 'Tambahan');
    body.appendChild(badge);
  }

  const foot = el('div', 'menu-card-foot');
  foot.appendChild(el('span', 'menu-card-price', Rp(item.price)));

  const button = el('button', 'btn btn-primary btn-md menu-add');
  button.type = 'button';
  if (!item.available) {
    button.textContent = 'Habis';
    button.disabled = true;
  } else if (item.isAddon) {
    button.textContent = 'Pilih di keranjang';
    button.disabled = true;
  } else if (!menu.store.isOpen) {
    button.textContent = 'Tutup';
    button.disabled = true;
  } else {
    button.textContent = 'Tambah';
    button.dataset.add = item.id;
  }
  foot.appendChild(button);
  body.appendChild(foot);

  card.appendChild(body);
  return card;
}

function renderFooter(menu) {
  const node = document.getElementById('footer-address');
  if (!node) return;
  if (menu.config.stallAddressConfigured) {
    node.textContent = menu.config.stallAddress;
    node.hidden = false;
  } else {
    node.textContent = '';
    node.hidden = true;
  }
}

function wireWhatsApp(menu) {
  const message = 'Halo, Bu. Saya mau tanya menu dan stok hari ini.';
  for (const link of document.querySelectorAll('[data-wa]')) {
    if (menu.config.waConfigured) {
      link.href = `https://wa.me/${menu.config.waNumber}?text=${encodeURIComponent(message)}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.classList.remove('is-disabled');
      link.removeAttribute('aria-disabled');
    } else {
      link.href = '#';
      link.classList.add('is-disabled');
      link.setAttribute('aria-disabled', 'true');
    }

    if (!link.dataset.bound) {
      link.dataset.bound = '1';
      link.addEventListener('click', (event) => {
        if (!currentMenu?.config.waConfigured) {
          event.preventDefault();
          toast('WhatsApp warung belum siap.');
        }
      });
    }
  }
}

function initHeroPhoto() {
  const photo = document.getElementById('hero-photo');
  const bowl = document.getElementById('hero-bowl');
  if (!photo || !bowl) return;

  const showPhoto = () => {
    if (photo.naturalWidth > 0) {
      photo.hidden = false;
      bowl.hidden = true;
    }
  };
  if (photo.complete) showPhoto();
  photo.addEventListener('load', showPhoto);
  photo.addEventListener('error', () => {
    photo.hidden = true;
    bowl.hidden = false;
  });
}

// The hero source arrives with the menu config: the uploaded R2 photo when
// there is one, the static placeholder otherwise.
function applyHeroPhoto(url) {
  const photo = document.getElementById('hero-photo');
  const bowl = document.getElementById('hero-bowl');
  if (!photo || !bowl) return;
  const next = url || '/assets/hero.jpg';
  if (photo.getAttribute('src') === next) return;
  photo.hidden = true;
  bowl.hidden = false;
  photo.src = next;
}
