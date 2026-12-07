// Public configuration. These values are safe to expose: they are the stall
// name, the WhatsApp number customers are meant to message, and the pickup
// address. Contact details can also be stored in D1 (settings keys
// stall_address and wa_number) so the operator can change them from /kelola
// without a deploy (ADR-0011). Placeholders are detected so the UI can
// degrade gracefully.

const PLACEHOLDER = /\[[A-Z0-9_]+\]/;
const DEFAULT_STALL_NAME = 'Mie Ayam Bakso Ceker Pak Bonci';
const DEFAULTS = {
  WA_NUMBER: '[WA_NUMBER]',
  STALL_ADDRESS: '[STALL_ADDRESS]',
  MAPS_URL: '[MAPS_URL]'
};

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isPlaceholder(value) {
  return !value || PLACEHOLDER.test(value);
}

// Accepts what an operator types on a phone: 0812..., 62812..., +62 812...,
// or 812..., and returns digits in wa.me format (62...). Empty stays empty.
export function normalizeWaNumber(value) {
  const digits = clean(value).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('620')) return `62${digits.slice(3)}`;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isValidWaNumber(value) {
  return /^62\d{8,13}$/.test(normalizeWaNumber(value));
}

// `overrides` comes from D1. A null value means "not stored", so deployment
// config is used. A stored empty string means the operator cleared it and the
// UI should show nothing instead of falling back.
export function getPublicConfig(env = {}, overrides = {}, media = {}) {
  const stallName = clean(env.STALL_NAME) || DEFAULT_STALL_NAME;

  const addressOverride =
    overrides && typeof overrides.stallAddress === 'string' ? overrides.stallAddress : null;
  const waOverride =
    overrides && typeof overrides.waNumber === 'string' ? overrides.waNumber : null;

  const stallAddress =
    addressOverride !== null
      ? addressOverride.trim()
      : clean(env.STALL_ADDRESS) || DEFAULTS.STALL_ADDRESS;
  const waNumber =
    waOverride !== null
      ? normalizeWaNumber(waOverride)
      : normalizeWaNumber(clean(env.WA_NUMBER) || DEFAULTS.WA_NUMBER);
  const mapsUrl =
    isPlaceholder(clean(env.MAPS_URL) || DEFAULTS.MAPS_URL)
      ? ''
      : clean(env.MAPS_URL) || DEFAULTS.MAPS_URL;

  const waConfigured = !isPlaceholder(waNumber) && /^62\d{8,13}$/.test(waNumber);
  const stallAddressConfigured = !isPlaceholder(stallAddress);
  const mapsConfigured = !isPlaceholder(mapsUrl) && /^https:\/\//i.test(mapsUrl);

  // Only same-origin media paths are accepted. A stored value is never
  // rendered as an arbitrary URL.
  const mediaUrl = (value) =>
    typeof value === 'string' && /^\/media\/[a-z0-9][a-z0-9._-]*$/i.test(value)
      ? value
      : null;

  return {
    stallName,
    waNumber,
    waConfigured,
    stallAddress,
    stallAddressConfigured,
    mapsUrl,
    mapsConfigured,
    heroUrl: mediaUrl(media.heroUrl),
    qrisUrl: mediaUrl(media.qrisUrl),
    logoUrl: mediaUrl(media.logoUrl)
  };
}
