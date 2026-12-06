// Public configuration. These values are safe to expose: they are the stall
// name, the WhatsApp number customers are meant to message, and the pickup
// address. Placeholders are detected so the UI can degrade gracefully.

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

export function getPublicConfig(env = {}) {
  const stallName = clean(env.STALL_NAME) || DEFAULT_STALL_NAME;
  const waNumber = clean(env.WA_NUMBER) || DEFAULTS.WA_NUMBER;
  const stallAddress = clean(env.STALL_ADDRESS) || DEFAULTS.STALL_ADDRESS;
  const mapsUrl = clean(env.MAPS_URL) || DEFAULTS.MAPS_URL;

  const waConfigured = /^[1-9]\d{7,14}$/.test(waNumber) && !isPlaceholder(waNumber);
  const stallAddressConfigured = !isPlaceholder(stallAddress);
  const mapsConfigured = !isPlaceholder(mapsUrl) && /^https:\/\//i.test(mapsUrl);

  return {
    stallName,
    waNumber,
    waConfigured,
    stallAddress,
    stallAddressConfigured,
    mapsUrl,
    mapsConfigured
  };
}
