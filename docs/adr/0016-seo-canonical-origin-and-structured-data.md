# ADR-0016: Canonical origin, crawl files, and server-injected structured data

- Status: Accepted
- Date: 2026-12-22
- Deciders: Owner
- Related: `docs/SPEC.md` §8.9, §14, §15; `docs/OPERATIONS.md` §2.16; `src/seo.js`, `src/index.js`

## Context

The site was not set up for local search: no `robots.txt`, no sitemap, no
canonical link or social preview tags, and no schema.org data for
“Mie Ayam Bakso Ceker Pak Bonci”. The Worker answered on both the custom
domain and the `workers.dev` host, and on `/index.html` as well as `/`,
giving crawlers duplicate URLs. The operator edits the pickup address and
WhatsApp number in `/kelola` (ADR-0011) and uploads the hero photo to R2, so
structured data hardcoded in static HTML would drift from the page. The
strict CSP (`script-src 'self'`) stays unchanged.

## Decision

**One canonical origin: `SITE_URL` = `https://mieayampbonci.ravlyr.my.id`.**
`wrangler.jsonc` declares `SITE_URL` in `vars`. On GET/HEAD, the Worker 301s
any `*.workers.dev` host to `env.SITE_URL + pathname + search` and 301s
`/index.html` to `/`. Local `127.0.0.1` and the custom domain are untouched.

**Static crawl files.** `public/robots.txt` allows `/`, disallows `/api/` and
`/kelola`, and points at the sitemap. `public/sitemap.xml` lists only the
homepage (`lastmod` 2026-12-22, weekly, priority 1.0). Pages that already
carry `meta robots noindex` (`/tiket`, `/kelola`, `/poster.html`, 404) are
not disallowed, so crawlers can still see the noindex.

**Head and social tags are static.** `public/index.html` carries the title,
meta description, canonical link, Open Graph tags (`og:image` is the static
`/assets/hero.jpg`, 1200×900), and Twitter card tags. `public/bayar.html`
adds a canonical link only.

**Restaurant JSON-LD is injected by the Worker from runtime values.**
`src/seo.js` builds a schema.org `Restaurant` object: name, alternateName,
url, image (uploaded hero URL prefixed with `SITE_URL`, else the static
fallback), description, servesCuisine, priceRange, currenciesAccepted,
paymentAccepted, `geo` coordinates from the Google Maps listing (place_id
`ChIJl8SmKmCLcC4RZH5GMgfvFwk`), `sameAs` (official Instagram), hasMenu,
10:00–17:00 Monday–Saturday opening hours (Sunday removed by the ADR-0015
amendment, 2026-12-28), and areaServed. `address`, `telephone`, and
`hasMap` are emitted only when configured, from D1 contact settings plus
deployment config (`getPublicConfig`). `renderStructuredData` escapes every
`<` as `\u003c`. On GET `/`, the Worker reads the asset HTML, replaces the
`<!--seo:jsonld-->` marker with the script tag, fills the footer address
paragraph for non-JS crawlers, rebuilds the response with `Cache-Control:
no-cache` (no `ETag`/`Content-Length`), and applies security headers. A D1
error falls back to the static page.

## Consequences

### Positive

- Crawlers see one homepage URL with accurate address, phone, map, and hero
  photo after every `/kelola` edit, with no deploy.
- The JSON-LD is a non-executable `application/ld+json` data block, so the
  strict CSP (`script-src 'self'`) needs no exception.
- No hardcoded phone number or address in `src/seo.js`; placeholders are
  never emitted.

### Negative

- Every homepage GET performs two small D1 settings reads.
- Homepage HTML is `no-cache` and rebuilt per request (no `ETag`).
- Opening hours in JSON-LD are static 10:00–17:00 Monday–Saturday; changing
  auto hours (ADR-0015) or turning them off requires editing `src/seo.js`.
- `og:image` points at the static `/assets/hero.jpg`, not an uploaded hero.
- The domain is repeated in `wrangler.jsonc`, `public/index.html`,
  `public/bayar.html`, `public/robots.txt`, `public/sitemap.xml`,
  `src/seo.js`, and the poster QR; a domain change updates each.

## Alternatives considered

- **Static JSON-LD with hardcoded phone/address/hero.** Rejected: drifts
  from `/kelola` edits and puts deployment values into committed HTML.
- **Worker `HTMLRewriter`.** Rejected: works, but a single marker replace
  keeps the dependency surface at zero and is easy to test locally.
- **Astro or another SSG.** Rejected for a small vanilla repo with no build
  step; it adds a toolchain for one injected block.
