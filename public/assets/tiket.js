// Customer ticket. Reads the order snapshot from sessionStorage; no server
// record exists by design.

import {
  Rp,
  copyText,
  el,
  formatDateTime,
  selectText,
  storageGet,
  toast
} from './util.js';

const TICKET_KEY = 'pb.ticket.v1';
const ticket = storageGet(TICKET_KEY, null, true);

if (isTicket(ticket)) {
  render(ticket);
} else {
  showEmpty();
}

function isTicket(value) {
  return Boolean(
    value &&
      typeof value === 'object' &&
      typeof value.code === 'string' &&
      value.code.length === 4 &&
      Array.isArray(value.lines)
  );
}

function showEmpty() {
  document.getElementById('ticket-empty').hidden = false;
  document.getElementById('ticket').hidden = true;
  document.getElementById('ticket-actions').hidden = true;
}

function render(order) {
  const config = order.config || {};
  const stallName = config.stallName || 'Pak Bonci';

  document.title = `Tiket #${order.code} · ${stallName}`;
  document.getElementById('ticket-empty').hidden = true;
  document.getElementById('ticket').hidden = false;
  document.getElementById('ticket-actions').hidden = false;

  document.getElementById('ticket-code').textContent = `#${order.code}`;
  document.getElementById('ticket-name').textContent = order.name || '';
  document.getElementById('ticket-meta').textContent = [
    order.typeLabel || (order.type === 'courier' ? 'Kurir instan' : 'Ambil sendiri'),
    formatDateTime(order.createdAt)
  ]
    .filter(Boolean)
    .join(' · ');

  renderLines(order);
  document.getElementById('ticket-total').textContent = Rp(order.estimatedTotal);

  const orderNote = document.getElementById('ticket-order-note');
  if (order.orderNote) {
    orderNote.textContent = `Catatan pesanan: ${order.orderNote}`;
    orderNote.hidden = false;
  } else {
    orderNote.hidden = true;
  }

  renderCourier(order, config);
  wireActions(order, config);
}

function renderLines(order) {
  const holder = document.getElementById('ticket-lines');
  holder.replaceChildren();

  for (const line of order.lines) {
    const row = el('div', 'ticket-line');
    row.appendChild(
      el('span', 'ticket-line-name', `${line.qty} × ${line.name}`)
    );
    row.appendChild(el('span', 'ticket-line-total', Rp(line.lineTotal)));

    const options = [];
    if (line.sayur === true) options.push('Sayur: pakai');
    if (line.sayur === false) options.push('Sayur: tanpa');
    if (line.addonName && line.addonPortions > 0) {
      options.push(`${line.addonName}: ${line.addonPortions} per porsi`);
    }
    if (options.length) {
      row.appendChild(el('span', 'ticket-line-options', options.join(' · ')));
    }
    if (line.note) {
      row.appendChild(
        el('span', 'ticket-line-options ticket-line-note', `Catatan: ${line.note}`)
      );
    }

    holder.appendChild(row);
  }
}

function renderCourier(order, config) {
  const card = document.getElementById('ticket-courier');
  if (order.type !== 'courier') {
    card.hidden = true;
    return;
  }

  card.hidden = false;
  const address = document.getElementById('ticket-address');
  const copy = document.getElementById('copy-address');
  const maps = document.getElementById('ticket-maps');

  if (config.stallAddressConfigured) {
    address.textContent = config.stallAddress;
    copy.hidden = false;
  } else {
    address.textContent = 'Alamat belum diatur. Minta alamat warung lewat WhatsApp.';
    copy.hidden = true;
  }

  if (config.mapsConfigured) {
    maps.href = config.mapsUrl;
    maps.hidden = false;
  } else {
    maps.hidden = true;
  }

  copy.addEventListener('click', async () => {
    if (!config.stallAddressConfigured) return;
    const ok = await copyText(config.stallAddress);
    toast(ok ? 'Alamat disalin.' : 'Tidak bisa menyalin. Salin manual dari tiket.');
  });
}

function wireActions(order, config) {
  const message = typeof order.message === 'string' ? order.message : '';
  const wa = document.getElementById('ticket-wa');
  const hint = document.getElementById('ticket-wa-hint');
  const copy = document.getElementById('ticket-copy');
  const messageBox = document.getElementById('ticket-message-box');
  const messageText = document.getElementById('ticket-message');

  if (config.waConfigured && message) {
    wa.href = `https://wa.me/${config.waNumber}?text=${encodeURIComponent(message)}`;
    wa.classList.remove('is-disabled');
    wa.removeAttribute('aria-disabled');
    hint.hidden = true;
  } else {
    wa.href = '#';
    wa.classList.add('is-disabled');
    wa.setAttribute('aria-disabled', 'true');
    hint.hidden = false;
    hint.textContent = config.waConfigured
      ? 'Pesan tidak tersedia. Kembali ke menu untuk memesan lagi.'
      : 'Nomor WhatsApp warung belum diatur. Salin pesan dan kirim manual.';
  }

  if (message) {
    messageText.textContent = message;
    messageBox.hidden = false;
  } else {
    messageBox.hidden = true;
  }

  copy.disabled = !message;
  copy.addEventListener('click', async () => {
    if (!message) return;
    const ok = await copyText(message);
    if (ok) {
      toast('Pesan disalin.');
    } else {
      messageBox.open = true;
      selectText(messageText);
      toast('Teks sudah dipilih. Salin manual dari teks pesan.');
    }
  });

  document.getElementById('ticket-print').addEventListener('click', () => {
    window.print();
  });
}
