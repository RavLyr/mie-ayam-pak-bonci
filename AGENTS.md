# AGENTS.md — Mie Ayam Bakso Ceker Pak Bonci

Instructions for coding agents working in this repository. Read this file first, then the document that matches the task.

## 1. What this is

A mobile-first web app for a small Indonesian street-food warung. Customers check today's store status and stock, build a cart, and send a structured order to the warung's WhatsApp. The owner/operator manages open/closed status and component-level stock from `/kelola`.

Phase 1 is deliberately small: no accounts, no payment gateway, no order database, no kitchen display.

## 2. Source of truth

| Concern | Source |
|---|---|
| Behavior, flows, rules, acceptance criteria | `docs/SPEC.md` |
| Visual language, components, copy tone | `docs/DESIGN.md` |
| Architecture decisions and trade-offs | `docs/adr/` |
| Deploy, menu updates, PIN, recovery | `docs/OPERATIONS.md` |
| Menu definitions (names, prices, components) | `menu.json` (planned; synced to D1) |
| Runtime state (open/closed, stock, info, contact details) | D1 |
| Working rules for agents | this file |

If code and docs disagree, stop and resolve the docs first. Do not silently invent behavior.

## 3. Current phase and boundaries

**Phase 1 — build this:**

- Customer menu, cart, checkout, WhatsApp message, ticket, `/bayar`.
- `/kelola`: PIN auth, open/close, info banner, component stock, item stock for items without components, contact details (address + WhatsApp), menu editor with photo uploads.
- Cloudflare Worker + D1 + static assets.

**Phase 2 — document only, do not build:**

- Hermes/WhatsApp gateway relay, bot token API, normalized inbound commands, aliases, order drafts.
- Do not add bot endpoints, alias tables, or gateway code unless the task explicitly moves the project to Phase 2.

## 4. Stack and constraints

- Cloudflare Workers + D1 + Workers Static Assets. One Worker serves `public/` and `/api/v1`.
- Vanilla HTML, CSS, and ES modules. No React/Vue/Svelte, no bundler, no build step.
- Wrangler for local dev and deploy.
- Mobile-first. Customer pages must work at 360 px width. `/kelola` is used one-handed on a phone.
- UI copy and WhatsApp templates: Indonesian, casual, direct. Follow `docs/DESIGN.md` §8: one “kamu” voice, everyday words, no em dashes, no “Anda” or “Silakan”. Technical docs and code comments: English.
- No hardcoded menu, prices, stock, or store status in frontend code. Fetch `/api/v1/menu` and `/api/v1/admin/state`.

## 5. Hard rules

### Product

- Dine-in is walk-in only. Do not add dine-in checkout, table numbers, or dine-in orders to the cart.
- Online checkout supports pickup only. Everyone picks up at the warung and gives their name. Do not add courier ordering or ongkir.
- WhatsApp is the order record. Do not add an `orders` table, order status lifecycle, reservations, or payment state.
- Online checkout is prepaid by static QRIS. The customer sends the order with a `wa.me` link and then attaches the payment screenshot in the same WhatsApp chat. Cash and dine-in are walk-in only, never a checkout option.
- Payment is static QRIS and nothing else online. No payment gateway, no webhook, no reconciliation, no proof storage.
- The app never reads, decodes, encodes, or uploads the payment screenshot. Do not reintroduce a file input, a canvas re-encode, a share-sheet call, an upload route, an R2 object, or a D1 column for it.
- The payment step holds the next action for 5 seconds (ADR-0014). It is pacing, not verification. Do not turn it into a payment check.
- Stock is boolean at component level. No integer counts, no reservations, no decrement on order.
- Auto hours are on by default via Cloudflare cron (`wrangler.jsonc` `triggers.crons`, `src/schedule.js`): `0 3 * * 1-6` UTC opens at 10.00 WIB and `0 10 * * 1-6` UTC closes at 17.00 WIB Monday–Saturday WIB, with reason `Sudah lewat jam buka` and estimate `Besok, 10.00` (Saturday close: `Senin, 10.00`) (ADR-0015). Sunday is skipped in code via `isOpenDay` (`{ action: 'skipped', reason: 'sunday' }`, no writes), so the warung stays closed unless opened manually. Both write actor `schedule` (rendered “jadwal”). Opening resets all stock to available; closing preserves stock. `/kelola` default schedule note reads “Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.”
- Manual control always wins (ADR-0015): a manual close before 10.00 WIB sets `auto_hold_date` and skips that day's automatic open; a manual close at or after 10.00 WIB sets no hold; a manual open and turning auto back on clear the hold; turning auto off makes both crons no-ops. Do not add fixed weekly schedules or holiday calendars.
- `/poster.html` is a print-only A4 page (`noindex`, not linked from customer pages) whose QR (`/assets/qr-pesan.svg`) encodes the production home URL.
- All items sold out must show a banner and block checkout. Do not auto-close the warung.
- `/kelola` edits item content (name, description, price, category) and item visibility, uploads photos to R2 (`MEDIA` bucket, served from `/media/*`), and edits the pickup address and WhatsApp number stored in D1 `settings` (ADR-0011). Component definitions and links stay code-owned in `menu.json` + sync, except links set in the editor form. Menu sync must never overwrite operator-edited content or availability (ADR-0010).
- The payment screenshot lives only on the customer's phone. The app has no code path that touches the file.

### Privacy and security

- Never collect customer phone numbers, street addresses, bank accounts, or full names. Checkout asks for a nickname and notes only.
- Do not log request bodies containing customer names or notes. Log status codes and error codes, not PII.
- Use `[WA_NUMBER]`, `[STALL_ADDRESS]`, `[MAPS_URL]` in docs and examples. Real values belong in deployment config, never in committed docs.
- Admin PIN: 6 digits, hashed with PBKDF2 + per-install salt. Session cookie: HttpOnly, SameSite=Lax, Secure on HTTPS, 7 days, path `/api/v1/admin`.
- Rate-limit PIN attempts in D1: 5 failures per 15 minutes per IP.
- All SQL uses prepared statements with bound parameters. Never interpolate user input into SQL.
- State-changing admin requests require same-origin `Origin` when the header is present.
- Do not put secrets in `wrangler.jsonc`, source, or client code. The session secret lives in D1 `settings`, generated at runtime.
- SEO: the canonical origin is `SITE_URL`; structured data comes from D1 contact/media via `src/seo.js` (never hardcode phone or address); `public/robots.txt` and `public/sitemap.xml` are static files (ADR-0016).

### UX

- Store status is always visible: open/closed, closure reason, reopen estimate, last update time.
- When closed, menu and prices stay visible; order buttons and checkout are disabled.
- Sold-out items are marked “Habis” and cannot be added.
- Every destructive or hard-to-reverse admin action gets a confirmation: close, open (resets stock), change PIN.
- `/kelola` touch targets: at least 56 px high. Customer touch targets: at least 44 px.
- Do not use color alone to communicate status; pair it with text and an icon.
- Respect `prefers-reduced-motion`.
- No SaaS gradients, no glassmorphism, no generic dashboard templates, no stock photos. Blue is the gerobak brand color; keep it flat and print-like.

## 6. Planned repo layout

```text
AGENTS.md
task.md
menu.json
wrangler.jsonc
package.json
migrations/
  0001_init.sql
src/
  index.js        Worker entry: /api/* -> API, everything else -> ASSETS; scheduled() cron handler
  api.js          Router and request validation
  auth.js         PIN hash, session cookie, rate limit
  db.js           D1 queries and availability computation
  config.js       Public config and placeholder detection
  http.js         JSON responses, errors, body parsing, origin check
  schedule.js     Auto hours: cron -> open/close at 10.00 / 17.00 WIB Mon-Sat, Sunday skipped (ADR-0015)
  seo.js          Canonical origin, Restaurant JSON-LD, HTML escaping (ADR-0016)
public/
  robots.txt      Crawl rules + sitemap URL
  sitemap.xml     Homepage URL list
  index.html      Customer menu + cart
  kelola.html     Operator dashboard
  tiket.html      Customer order ticket
  bayar.html      Static QRIS / payment instructions
  poster.html     A4 QR poster (print-only, noindex, not linked from customer pages)
  404.html
  assets/
    app.css
    menu.js
    cart.js
    kelola.js
    tiket.js
    util.js
    hero.jpg
    menu/           Item preview photos (<item-id>.jpg)
    bowl.svg
    qris.png
    favicon.svg
    qr-pesan.svg    QR for the poster, encodes the production home URL
    poster.css      Poster print styles
    poster.js       Print button wiring
    fonts/
scripts/
  menu-sync.mjs
  menu.schema.json
docs/
  SPEC.md
  DESIGN.md
  OPERATIONS.md
  adr/
    0016-seo-canonical-origin-and-structured-data.md
```

## 7. Commands (target)

```bash
npm install
npm run setup          # apply migrations + sync menu, local D1
npm run dev            # wrangler dev
npm run menu:sync      # validate menu.json and upsert to local D1
npm run menu:sync:remote
npm run deploy
npm run check          # syntax check
```

## 8. Data invariants

- `store_status` has exactly one row, `id = 1`.
- `components.is_available` and `menu_items.is_available` are the only stock state.
- `menu_items.is_active` / `components.is_active` mean “exists in the menu”; they are not daily stock.
- An item is sellable when `is_active = 1`, `is_available = 1`, and every required component is available.
- Optional components never block an item. Sayur is optional for all mie.
- Every status/stock write sets `updated_at` and `updated_by` (`system`, `admin`, `menu-sync`, `schedule`, later `bot`).
- Auto-hours state lives in `settings`: `auto_hours` (`'1'`/`'0'`; missing means on) and `auto_hold_date` (WIB date or empty string), managed by `/kelola` and the cron, not hand-edited (ADR-0015).
- `menu.json` is the source of truth for structure (components, links, add-on flags, sort order) and the seed for item content. D1 is the runtime source of truth for item content (edited in `/kelola`), availability, store status, and contact details (`stall_address`, `wa_number` in `settings`, which override deployment config once saved). Photos uploaded in `/kelola` live in R2 (`MEDIA`, `/media/*`); the files under `/assets/menu/` are fallback placeholders only.
- Customer pages contain no link to `/kelola`. The operator opens `/kelola` directly; customer and admin surfaces stay separate.
- Order codes are client-generated, 4 characters, and never stored server-side.

## 9. Definition of done (Phase 1)

- Customer can see status, info, menu, prices, and sold-out state on a 360 px viewport.
- Customer can add items, choose sayur/no sayur, add bakso, add a note, and stay within 10 per item and 20 total units.
- Checkout re-fetches the menu, blocks when closed or all sold out, and handles items that sold out mid-session.
- WhatsApp message contains code, nickname, type, items, options, notes, estimated total, and payment note.
- Customer can copy the message if `wa.me` fails, and can open a readable ticket.
- Operator can set up a PIN, log in, stay logged in for 7 days, log out, and change the PIN.
- Operator can open/close the warung, set an info banner, and toggle components with visible impact.
- Opening resets stock; closing preserves it.
- No customer phone number, street address, bank account, or full name is requested or stored.
- API returns no-store JSON; no secrets in the client bundle.
- `npm run check` passes; manual mobile flow verified.

## 10. Change protocol

1. Read `docs/SPEC.md` and the relevant ADR before changing behavior.
2. If the change alters a decision, add or update an ADR first.
3. Update `docs/SPEC.md` or `docs/DESIGN.md` in the same change.
4. Keep the diff small. Do not add dependencies or abstractions without a concrete need.
5. Do not build Phase 2 features “while here”.
6. Verify with the commands above and a mobile-width browser check.

## 11. Documentation map

- `docs/SPEC.md` — what the system does, rules, data model, API, acceptance criteria.
- `task.md` — implementation sequence and breakdown; derived from SPEC, never overrides it.
- `docs/DESIGN.md` — how it looks and feels, components, page layouts, copy.
- `docs/OPERATIONS.md` — how to deploy, configure, update the menu, recover.
- `docs/adr/0001`–`0016` — why the architecture is what it is.
