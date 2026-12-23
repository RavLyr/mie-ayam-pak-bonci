// Technical SEO: canonical origin, schema.org Restaurant JSON-LD, and HTML
// escaping for server-rendered snippets (ADR-0016).

export const SITE_URL = 'https://mieayampbonci.ravlyr.my.id';

// Warung facts that do not live in D1. Coordinates come from the Google Maps
// listing "Mie Ayam Bakso Ceker Pak Bonci" (place_id ChIJl8SmKmCLcC4RZH5GMgfvFwk).
const GEO = { latitude: -6.998601, longitude: 110.4260968 };
const SAME_AS = ['https://www.instagram.com/mieayamceker_pakbonci/'];
const DESCRIPTION =
  'Warung mie ayam, bakso, dan ceker di Singosari Raya, Pleburan, Semarang Selatan. Buka 10.00–17.00. Pesan online, bayar QRIS, ambil di warung.';

export function buildStructuredData(config, media) {
  const heroPath =
    config.heroUrl ||
    (media && typeof media.heroUrl === 'string' && /^\/media\/[a-z0-9][a-z0-9._-]*$/i.test(media.heroUrl)
      ? media.heroUrl
      : null);

  const data = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${SITE_URL}/#warung`,
    name: config.stallName,
    alternateName: 'Mie Ayam Pak Bonci',
    url: `${SITE_URL}/`,
    image: heroPath ? `${SITE_URL}${heroPath}` : `${SITE_URL}/assets/hero.jpg`,
    description: DESCRIPTION,
    servesCuisine: ['Mie Ayam', 'Bakso', 'Masakan Indonesia'],
    priceRange: 'Rp',
    currenciesAccepted: 'IDR',
    paymentAccepted: 'QRIS',
    geo: {
      '@type': 'GeoCoordinates',
      latitude: GEO.latitude,
      longitude: GEO.longitude
    },
    sameAs: [...SAME_AS],
    hasMenu: `${SITE_URL}/#menu`,
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday'
        ],
        opens: '10:00',
        closes: '17:00'
      }
    ],
    areaServed: { '@type': 'City', name: 'Semarang' }
  };

  if (config.stallAddressConfigured) {
    data.address = {
      '@type': 'PostalAddress',
      streetAddress: config.stallAddress,
      addressLocality: 'Semarang',
      addressRegion: 'Jawa Tengah',
      addressCountry: 'ID'
    };
  }

  if (config.waConfigured) {
    data.telephone = `+${config.waNumber}`;
  }

  if (config.mapsConfigured) {
    data.hasMap = config.mapsUrl;
  }

  return data;
}

export function renderStructuredData(config, media) {
  // Escaping `<` keeps a stored address or name from closing the script tag.
  const json = JSON.stringify(buildStructuredData(config, media)).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">${json}</script>`;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
