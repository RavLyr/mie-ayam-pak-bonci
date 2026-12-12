// Photo prep for /kelola: rotate, zoom, pan, then re-encode on the device
// until the blob fits the server cap. Nothing is uploaded before the crop is
// confirmed, and the server still validates magic bytes, size, and pixels.

export const MAX_UPLOAD_BYTES = 1950000; // server refuses > 2 MiB
const MAX_SOURCE_SIDE = 3200; // large enough for a 2x zoom crop
const MAX_SOURCE_PIXELS = 24e6; // keep a 48 MP phone photo from eating RAM
const PREVIEW_SIDE = 900;
const MAX_ZOOM = 3;

export const PHOTO_KINDS = {
  logo: {
    title: 'Atur logo',
    hint: 'Kotak 1 banding 1. Bagian di luar bingkai terpotong. Geser, cubit, atau pakai penggeser.',
    frame: [1024, 1024]
  },
  hero: {
    title: 'Atur foto besar',
    hint: 'Kotak 4 banding 3. Bagian di luar bingkai terpotong. Geser, cubit, atau pakai penggeser.',
    frame: [1600, 1200]
  },
  qris: {
    title: 'Atur gambar QRIS',
    hint: 'Pakai gambar utuh supaya QR tetap bisa discan. Putar kalau perlu, jangan potong kotak QR.',
    frame: null
  },
  item: {
    title: 'Atur foto menu',
    hint: 'Potret. Bagian di luar bingkai terpotong. Geser, cubit, atau pakai penggeser.',
    frame: [720, 935]
  }
};

let els = null;
let session = 0;
let state = null;
let pending = null;
let lastFocus = null;
let paintFrame = 0;
let metaTimer = 0;
let metaToken = 0;
let confirming = false;
let webpProbe = null;

const pointers = new Map();
let gesture = null;

export function initPhotoEditor() {
  const dialog = document.getElementById('photo-dialog');
  if (!dialog || els) return;

  els = {
    dialog,
    canvas: document.getElementById('photo-canvas'),
    title: document.getElementById('photo-title'),
    hint: document.getElementById('photo-hint'),
    meta: document.getElementById('photo-meta'),
    zoom: document.getElementById('photo-zoom'),
    rotateLeft: document.getElementById('photo-rotate-left'),
    rotateRight: document.getElementById('photo-rotate-right'),
    reset: document.getElementById('photo-reset'),
    confirm: document.getElementById('photo-confirm'),
    cancel: document.getElementById('photo-cancel')
  };

  els.rotateLeft.addEventListener('click', () => rotate(-90));
  els.rotateRight.addEventListener('click', () => rotate(90));
  els.reset.addEventListener('click', () => {
    if (!state) return;
    state.ox = 0;
    state.oy = 0;
    setZoom(1);
    queuePaint();
  });
  els.zoom.addEventListener('input', () => {
    if (!state) return;
    setZoom(Number(els.zoom.value));
    queuePaint();
  });
  els.confirm.addEventListener('click', onConfirm);
  els.cancel.addEventListener('click', () => els.dialog.close());
  window.addEventListener('resize', () => {
    if (state) requestAnimationFrame(fitCanvas);
  });
  els.dialog.addEventListener('close', () => {
    session += 1;
    const waiter = pending;
    pending = null;
    state = null;
    confirming = false;
    pointers.clear();
    gesture = null;
    if (waiter) waiter(null);
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    lastFocus = null;
  });

  const canvas = els.canvas;
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
}

// Returns { blob, width, height } or null when the operator cancels.
// Throws a short Indonesian message when the file cannot be opened.
export async function openPhotoEditor(file, kind = 'item') {
  initPhotoEditor();
  if (!els || !file) return null;

  const spec = PHOTO_KINDS[kind] || PHOTO_KINDS.item;
  if ((file.size || 0) > 40 * 1024 * 1024) {
    throw new Error('Foto terlalu besar untuk dibuka. Pilih foto di bawah 40 MB.');
  }

  const id = showShell(spec);
  let source;
  try {
    source = await decode(file);
  } catch {
    if (session === id) els.dialog.close();
    throw new Error('Foto ini belum bisa dibuka. Pakai JPG, PNG, atau WebP.');
  }
  if (session !== id) {
    source.dispose();
    return null;
  }

  const frame = spec.frame
    ? { frameW: spec.frame[0], frameH: spec.frame[1] }
    : qrisFrame(0, source);
  state = {
    kind,
    spec,
    source,
    rotation: 0,
    zoom: 1,
    ox: 0,
    oy: 0,
    frameW: frame.frameW,
    frameH: frame.frameH
  };

  els.title.textContent = spec.title;
  els.hint.textContent = spec.hint;
  els.zoom.value = '1';
  els.confirm.disabled = false;
  els.confirm.textContent = 'Pakai foto';

  resizeCanvas();
  paint();
  scheduleMeta();

  return new Promise((resolve) => {
    pending = resolve;
  });
}

function showShell(spec) {
  if (pending) {
    const waiter = pending;
    pending = null;
    waiter(null);
  }
  session += 1; // a close during decode must invalidate this open
  if (!els.dialog.open) {
    lastFocus = document.activeElement;
    els.dialog.showModal();
  }
  els.title.textContent = spec.title;
  els.hint.textContent = spec.hint;
  els.meta.textContent = 'Menyiapkan foto…';
  els.confirm.disabled = true;
  els.confirm.textContent = 'Pakai foto';
  els.zoom.value = '1';
  const ctx = els.canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, els.canvas.width, els.canvas.height);
  return session;
}

// --- decode ---------------------------------------------------------------

async function decode(file) {
  const type = String(file.type || '').toLowerCase();
  if (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp') {
    throw new Error('bad_type');
  }

  // Decode at reduced size when the header says the photo is huge. Only the
  // width is passed so the aspect stays intact whatever the browser does
  // with EXIF orientation.
  const known = await peekDimensions(file);
  const options = { imageOrientation: 'from-image' };
  if (known) {
    const pixels = known.width * known.height;
    const scale = Math.min(
      1,
      MAX_SOURCE_SIDE / Math.max(known.width, known.height),
      Math.sqrt(MAX_SOURCE_PIXELS / pixels)
    );
    if (scale < 0.98) {
      options.resizeWidth = Math.max(1, Math.round(known.width * scale));
      options.resizeQuality = 'high';
    }
  }

  let bitmap = null;
  if ('createImageBitmap' in window) {
    try {
      bitmap = await createImageBitmap(file, options);
    } catch {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        bitmap = null;
      }
    }
  }

  if (bitmap) {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= MAX_SOURCE_SIDE) {
      return {
        draw: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        dispose: () => bitmap.close?.()
      };
    }
    const scale = MAX_SOURCE_SIDE / longest;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return { draw: canvas, width: canvas.width, height: canvas.height, dispose: () => {} };
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    return {
      draw: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      dispose: () => {}
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// --- header peek ----------------------------------------------------------

function u16be(bytes, offset) {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function u32be(bytes, offset) {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function u24le(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

// Reads just enough of the file to learn its pixel size before decoding.
function readDimensions(bytes) {
  try {
    if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e) {
      return { width: u32be(bytes, 16), height: u32be(bytes, 20) };
    }
    if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < bytes.length) {
        if (bytes[offset] !== 0xff) return null;
        const marker = bytes[offset + 1];
        if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
          offset += 2;
          continue;
        }
        const length = u16be(bytes, offset + 2);
        if (length < 2) return null;
        const isSof =
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf);
        if (isSof) {
          return {
            height: u16be(bytes, offset + 5),
            width: u16be(bytes, offset + 7)
          };
        }
        offset += 2 + length;
      }
      return null;
    }
    if (bytes.length > 30 && bytes[0] === 0x52 && bytes[8] === 0x57 && bytes[9] === 0x45) {
      const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
      if (chunk === 'VP8X') {
        return { width: 1 + u24le(bytes, 24), height: 1 + u24le(bytes, 27) };
      }
      if (chunk === 'VP8 ') {
        if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
        return { width: u16be(bytes, 26) & 0x3fff, height: u16be(bytes, 28) & 0x3fff };
      }
      if (chunk === 'VP8L') {
        const bits = u32be(bytes, 21);
        return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function peekDimensions(file) {
  try {
    const head = new Uint8Array(await file.slice(0, 262144).arrayBuffer());
    return readDimensions(head);
  } catch {
    return null;
  }
}

// --- geometry -------------------------------------------------------------

function rotatedSize(src, rotation) {
  const swap = rotation === 90 || rotation === 270;
  return {
    width: swap ? src.height : src.width,
    height: swap ? src.width : src.height
  };
}

function baseScale() {
  const size = rotatedSize(state.source, state.rotation);
  return Math.max(state.frameW / size.width, state.frameH / size.height);
}

function maxOffset() {
  const size = rotatedSize(state.source, state.rotation);
  const scale = baseScale() * state.zoom;
  return {
    x: Math.max(0, (size.width * scale - state.frameW) / 2),
    y: Math.max(0, (size.height * scale - state.frameH) / 2)
  };
}

function clampPan() {
  const limit = maxOffset();
  state.ox = Math.min(limit.x, Math.max(-limit.x, state.ox));
  state.oy = Math.min(limit.y, Math.max(-limit.y, state.oy));
}

function setZoom(value) {
  const next = Math.min(MAX_ZOOM, Math.max(1, value));
  state.zoom = next;
  els.zoom.value = String(next);
  clampPan();
}

function qrisFrame(rotation, src) {
  const size = rotatedSize(src, rotation);
  const scale = Math.min(1, 1000 / Math.max(size.width, size.height));
  return {
    frameW: Math.max(240, Math.round(size.width * scale)),
    frameH: Math.max(240, Math.round(size.height * scale))
  };
}

function rotate(delta) {
  if (!state) return;
  state.rotation = (state.rotation + delta + 360) % 360;
  if (state.kind === 'qris') {
    const frame = qrisFrame(state.rotation, state.source);
    state.frameW = frame.frameW;
    state.frameH = frame.frameH;
  }
  resizeCanvas();
  clampPan();
  queuePaint();
  scheduleMeta();
}

// --- paint ----------------------------------------------------------------

function resizeCanvas() {
  const canvas = els.canvas;
  const aspect = state ? state.frameW / state.frameH : 4 / 3;
  let width;
  let height;
  if (aspect >= 1) {
    width = PREVIEW_SIDE;
    height = Math.round(PREVIEW_SIDE / aspect);
  } else {
    height = PREVIEW_SIDE;
    width = Math.round(PREVIEW_SIDE * aspect);
  }
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  canvas.style.aspectRatio = `${Math.round(aspect * 10000) / 10000}`;
  canvas.style.width = '';
  requestAnimationFrame(fitCanvas);
}

// Keep the whole card inside the viewport on a phone: a portrait crop may
// not take the full card width if that would push the buttons off screen.
// The stage shrinks to whatever height is left after the card chrome.
function fitCanvas() {
  const canvas = els.canvas;
  const stage = canvas.parentElement;
  const card = stage?.closest('.modal-card');
  if (!stage || !card || !state) return;
  const aspect = state.frameW / state.frameH;
  const cardStyle = getComputedStyle(card);
  const inner =
    card.clientWidth -
    (parseFloat(cardStyle.paddingLeft) || 0) -
    (parseFloat(cardStyle.paddingRight) || 0);
  const stageWidth = Math.max(140, inner || 320);
  const chrome = card.getBoundingClientRect().height - stage.getBoundingClientRect().height;
  const room = window.innerHeight * 0.92 - chrome - 12;
  const width = Math.min(stageWidth, Math.max(150, room) * aspect, 460 * aspect);
  canvas.style.width = `${Math.max(120, Math.round(width))}px`;
}

function paintInto(canvas, scale, fill) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (fill) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  if (!state) return;

  const src = state.source;
  const scaleAll = baseScale() * state.zoom * scale;
  ctx.translate(width / 2 + state.ox * scale, height / 2 + state.oy * scale);
  ctx.rotate((state.rotation * Math.PI) / 180);
  ctx.scale(scaleAll, scaleAll);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src.draw, -src.width / 2, -src.height / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

function paint() {
  if (!state) return;
  paintInto(els.canvas, els.canvas.width / state.frameW, state.kind === 'qris');
}

function queuePaint() {
  if (paintFrame) return;
  paintFrame = requestAnimationFrame(() => {
    paintFrame = 0;
    paint();
  });
}

// --- gestures -------------------------------------------------------------

function snapshot() {
  const points = [...pointers.values()];
  return {
    ox: state.ox,
    oy: state.oy,
    zoom: state.zoom,
    p0: points[0] ? { ...points[0] } : { x: 0, y: 0 },
    dist:
      points.length >= 2
        ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y)
        : 0
  };
}

function onPointerDown(event) {
  if (!state) return;
  els.canvas.setPointerCapture(event.pointerId);
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  gesture = snapshot();
  els.canvas.classList.add('is-dragging');
}

function onPointerMove(event) {
  if (!state || !pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (!gesture) return;

  const points = [...pointers.values()];
  if (points.length === 1) {
    const rect = els.canvas.getBoundingClientRect();
    const ratio = rect.width ? state.frameW / rect.width : 1;
    state.ox = gesture.ox + (points[0].x - gesture.p0.x) * ratio;
    state.oy = gesture.oy + (points[0].y - gesture.p0.y) * ratio;
  } else if (points.length >= 2 && gesture.dist > 0) {
    const dist = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    setZoom(gesture.zoom * (dist / gesture.dist));
  }
  clampPan();
  queuePaint();
}

function onPointerUp(event) {
  pointers.delete(event.pointerId);
  gesture = pointers.size ? snapshot() : null;
  if (!pointers.size) els.canvas.classList.remove('is-dragging');
}

function onWheel(event) {
  if (!state) return;
  event.preventDefault();
  setZoom(state.zoom * (event.deltaY < 0 ? 1.08 : 1 / 1.08));
  queuePaint();
}

// --- output ---------------------------------------------------------------

function supportsWebp() {
  if (webpProbe) return webpProbe;
  webpProbe = new Promise((resolve) => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    try {
      canvas.toBlob((blob) => resolve(Boolean(blob && blob.type === 'image/webp')), 'image/webp', 0.8);
    } catch {
      resolve(false);
    }
  });
  return webpProbe;
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    } catch {
      resolve(null);
    }
  });
}

const QUALITY_STEPS = [0.92, 0.86, 0.8, 0.73, 0.66, 0.58, 0.5, 0.42];

async function encodeWithin(canvas, type) {
  if (type === 'image/png') {
    const blob = await toBlob(canvas, 'image/png');
    return blob && blob.type === 'image/png' ? blob : null;
  }
  for (const quality of QUALITY_STEPS) {
    const blob = await toBlob(canvas, type, quality);
    if (!blob) return null;
    if (blob.type !== type) return blob; // browser ignored the requested type
    if (blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  return null;
}

async function renderOutput(current) {
  if (!current) throw new Error('Tidak ada foto.');
  const type = current.kind === 'qris' ? 'image/png' : (await supportsWebp()) ? 'image/webp' : 'image/jpeg';
  let width = current.frameW;
  let height = current.frameH;

  for (let round = 0; round < 4; round += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    // PNG keeps transparency; JPEG cannot, so it gets a flat paper backing
    // instead of black.
    const fill = current.kind === 'qris' || type === 'image/jpeg';
    paintInto(canvas, canvas.width / current.frameW, fill);
    const blob = await encodeWithin(canvas, type);
    if (blob && blob.size <= MAX_UPLOAD_BYTES) {
      return { blob, width: canvas.width, height: canvas.height };
    }
    width *= 0.85;
    height *= 0.85;
  }
  throw new Error('Gambar ini terlalu berat. Coba foto lain.');
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function scheduleMeta() {
  clearTimeout(metaTimer);
  metaToken += 1;
  els.meta.textContent = 'Menghitung ukuran…';
  metaTimer = setTimeout(updateMeta, 260);
}

async function updateMeta() {
  const token = ++metaToken;
  const current = state;
  if (!current) return;
  try {
    const output = await renderOutput(current);
    if (token !== metaToken || !state) return;
    els.meta.textContent = `${output.width} × ${output.height} px · ${formatBytes(output.blob.size)}`;
  } catch (problem) {
    if (token === metaToken) els.meta.textContent = problem.message || 'Ukuran tidak terbaca.';
  }
}

async function onConfirm() {
  const current = state;
  if (!current || confirming) return;
  confirming = true;
  els.confirm.disabled = true;
  els.confirm.textContent = 'Menyiapkan…';
  try {
    const output = await renderOutput(current);
    const waiter = pending;
    pending = null;
    const result = { ...output, kind: current.kind };
    if (state === current) state = null;
    els.dialog.close();
    if (waiter) waiter(result);
  } catch (problem) {
    els.meta.textContent = problem.message || 'Gambar gagal disiapkan. Coba foto lain.';
    els.confirm.disabled = false;
    els.confirm.textContent = 'Pakai foto';
  } finally {
    confirming = false;
  }
}
