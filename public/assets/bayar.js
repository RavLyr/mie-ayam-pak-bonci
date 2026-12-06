// Static payment instructions. The app never processes or records a payment.
// The QRIS image is served only if the operator placed a real one.

import { fetchJson, storageGet, toast } from './util.js';

const TICKET_KEY = 'pb.ticket.v1';
const ticket = storageGet(TICKET_KEY, null, true);
const code = ticket && typeof ticket.code === 'string' ? ticket.code : '';
let config = ticket && ticket.config ? ticket.config : null;

init();

async function init() {
  const codeNode = document.getElementById('pay-code');
  if (code) {
    codeNode.textContent = `Pesanan #${code}`;
    codeNode.hidden = false;
  }

  wireQris();

  if (!config || typeof config.waConfigured !== 'boolean') {
    try {
      const menu = await fetchJson('/api/v1/menu');
      config = menu.config;
    } catch {
      config = null;
    }
  }

  wireWhatsApp();
}

function wireQris() {
  const image = document.getElementById('qris-image');
  const missing = document.getElementById('qris-missing');

  const showImage = () => {
    image.hidden = false;
    missing.hidden = true;
  };
  const showMissing = () => {
    image.hidden = true;
    missing.hidden = false;
  };

  image.addEventListener('load', showImage);
  image.addEventListener('error', showMissing);

  if (image.complete) {
    if (image.naturalWidth > 0) showImage();
    else showMissing();
  }
}

function wireWhatsApp() {
  const link = document.getElementById('pay-wa');
  const hint = document.getElementById('pay-wa-hint');

  if (!config || !config.waConfigured) {
    link.href = '#';
    link.classList.add('is-disabled');
    link.setAttribute('aria-disabled', 'true');
    hint.hidden = false;
    hint.textContent =
      'Nomor WhatsApp warung belum diatur. Minta QRIS dan detail transfer langsung ke warung.';
    return;
  }

  const message = `Halo, Bu. Saya mau minta QRIS${
    code ? ` untuk pesanan #${code}` : ''
  } di ${config.stallName || 'Pak Bonci'}.`;
  link.href = `https://wa.me/${config.waNumber}?text=${encodeURIComponent(message)}`;
  link.classList.remove('is-disabled');
  link.removeAttribute('aria-disabled');
  hint.hidden = true;

  link.addEventListener('click', () => {
    toast('Kirim tangkapan layar bukti bayar setelah transfer.');
  });
}
