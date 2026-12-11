# TASKS — Mie Ayam Bakso Ceker Pak Bonci (Phase 1)

Implementation breakdown derived from `docs/SPEC.md`, `docs/DESIGN.md`, and
`docs/adr/`. This file sequences the work. It does not change behavior: if a
task here disagrees with SPEC, SPEC wins and this file gets fixed.

Status legend: `[ ]` todo, `[x]` done. A task is done only when its check
passes, not when its files exist.

Current status (2026-12-06): T01–T27 complete and verified locally at 360 px.
T28 waits on real deployment values (`WA_NUMBER`, `STALL_ADDRESS`, QRIS image,
hero photo, D1 `database_id`).

## Why there is no separate FRD

A standalone FRD (Functional Requirements Document) is not needed here.
SPEC already contains everything an FRD would carry:

| FRD element | Covered in |
|---|---|
| Purpose and scope | SPEC §1–§3 |
| Users and roles | SPEC §4 |
| Functional requirements | SPEC §6–§9 |
| Data requirements | SPEC §10 |
| Interfaces (API, WhatsApp) | SPEC §11–§12 |
| Validation and edge cases | SPEC §13 |
| Non-functional requirements | SPEC §14 |
| Acceptance criteria (sign-off list) | SPEC §15 |

A second document would duplicate these sections and drift out of sync.
SPEC stays the single source of truth. If an external party ever needs a
formal sign-off document, derive a numbered FR list from SPEC at that
point and mark SPEC as authoritative. The traceability below maps every
acceptance criterion to the task that proves it.

## Inputs still placeholder (not blockers for early tasks)

- `[WA_NUMBER]` — real value goes in `wrangler.jsonc` vars at deploy.
- `[STALL_ADDRESS]` — real value goes in `wrangler.jsonc` vars at deploy.
- `[MAPS_URL]` — a real value is already set in `wrangler.jsonc` vars.
- `public/assets/qris.png` — placeholder handling until the real image lands.
- `public/assets/hero.jpg` — illustrated bowl fallback until the photo lands.

## Milestone 0 — Foundation

- [x] **T01 Project skeleton and scripts**
  - Depends on: —
  - Create `package.json` with target scripts from AGENTS.md §7
    (`setup`, `dev`, `menu:sync`, `menu:sync:remote`, `deploy`, `check`).
  - Finalize `wrangler.jsonc`: `src/index.js` entry, `./public` assets,
    `run_worker_first: true`, `not_found_handling: "404-page"`, D1 binding
    `DB`, public vars (MAPS_URL already configured).
  - Check: `npx wrangler --version` works after `npm install`.
  - Spec: AGENTS.md §6–§7, OPERATIONS.md §2.

- [x] **T02 D1 schema migration**
  - Depends on: T01
  - Create `migrations/0001_init.sql`: `components`, `menu_items`,
    `menu_item_components` (PK pair), `store_status`, `settings`,
    `login_attempts` per SPEC §10.1.
  - Seed `store_status` with exactly one row: `id = 1`, `is_open = 0`,
    null closure fields, `updated_by = 'system'`.
  - Check: local migration applies cleanly; `store_status` has one row.
  - Spec: §10.1. Acceptance: foundation for #11–#17.

- [x] **T03 `menu.json` (source of truth for menu data)**
  - Depends on: —
  - Write all 6 components and 12 items from SPEC §6.1–§6.2 with
    `sortOrder`, categories (`menu`, `tambahan`, `minuman`), `isAddon`
    (bakso only), and component links (`sayur` optional on all mie).
  - Check: shape matches SPEC §6.4 example; 19 links total.
  - Spec: §6.

- [x] **T04 Menu sync script**
  - Depends on: T02, T03
  - Create `scripts/menu-sync.mjs` + `scripts/menu.schema.json`.
  - Validate `menu.json`, then upsert components, items, links.
  - Preserve existing `is_available`; insert new rows with
    `is_available = 1`; missing rows become `is_active = 0`, never deleted.
  - Support `--local` and `--remote`; set `updated_by = 'menu-sync'`.
  - Check: `npm run setup` and `npm run menu:sync` populate local D1;
    re-running sync does not reset a manually toggled `is_available`.
  - Spec: §6.4. Acceptance: foundation for #1, #2.

## Milestone 1 — Backend read path

- [x] **T05 HTTP helpers**
  - Depends on: T01
  - Create `src/http.js`: JSON responses with `Cache-Control: no-store`,
    error format `{ "error": { code, message } }` (§11.3), body parsing
    with size limit, same-origin `Origin` check for state-changing admin
    requests when the header is present.
  - Create `src/config.js`: reads env vars, detects placeholder tokens,
    derives `waConfigured`, `stallAddressConfigured`, `mapsConfigured`
    (maps also requires `https://`).
  - Check: unknown route returns 404 JSON; placeholder config reports
    `false` flags (except the already-configured maps value).
  - Spec: §11.1 notes, §11.3, §14 security.

- [x] **T06 Availability computation**
  - Depends on: T02
  - Create `src/db.js`: prepared-statement queries only; compute item
    sellability exactly per §6.3 (active + item available + every required
    component active and available; optional components never block).
  - Compute `meta.allSoldOut` and `meta.openForOrders`
    (`isOpen && at least one item available`).
  - Check: with `ceker` off, `mie-ayam-ceker`, `mie-ayam-bakso-ceker`, and
    standalone `ceker` return `available: false`; others stay sellable.
    With `sayur` off, all mie stay sellable.
  - Spec: §6.3. Acceptance: #16, #18 (server side).

- [x] **T07 Worker entry and public API**
  - Depends on: T05, T06
  - Create `src/index.js` (API routes to router, everything else to
    `ASSETS`, security headers on HTML) and `src/api.js` router.
  - Implement `GET /api/v1/health` and `GET /api/v1/menu` with the exact
    response shape in §11.1 (active items only, `sort_order`, inactive
    components omitted, required inactive component = unavailable).
  - Check: response matches §11.1 shape; no hardcoded names or prices in
    `src/` or `public/` (grep proves it).
  - Spec: §11.1. Acceptance: #1, #2 (server side).

## Milestone 2 — Admin authentication

- [x] **T08 PIN, session cookie, and rate limit**
  - Depends on: T02, T05
  - Create `src/auth.js`:
    - Setup/login/logout/change-PIN with PBKDF2 + per-install salt,
      iterations stored in `settings`.
    - Reject trivial PINs: identical digits, `123456`, ascending or
      descending sequences.
    - Session cookie: `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS,
      7 days, `Path=/api/v1/admin`; value is HMAC-signed, secret only in D1.
    - Changing the PIN rotates `session_secret`, invalidating old sessions.
    - Rate limit in `login_attempts`: 5 failures / 15 min / IP, 15-minute
      lockout, expired windows reset, opportunistic prune of old rows.
  - Check: 6th wrong attempt returns 429; correct PIN after lockout
    window works; old cookie fails after PIN change.
  - Spec: §9.1, ADR-0007. Acceptance: #11, #12, #19 (no PII in auth).

- [x] **T09 Admin session endpoints and guard**
  - Depends on: T07, T08
  - Implement `GET /admin/session`, `POST /admin/setup` (409 if already
    configured), `POST /admin/login`, `POST /admin/logout` per §11.2.
  - Guard: every other `/admin/*` endpoint requires a valid session.
  - Check: unauthenticated `GET /admin/state` returns 401; setup cannot
    run twice server-side.
  - Spec: §11.2. Acceptance: #11 (setup race: PIN must be claimed
    immediately after deploy, per OPERATIONS.md §2.7).

## Milestone 3 — Admin state writes

- [x] **T10 Admin state read**
  - Depends on: T06, T09
  - Implement `GET /admin/state` with the §11.2 shape: raw `isAvailable`
    plus computed `available`, active rows in `sort_order`, same `config`
    as public.
  - Check: state and public menu agree on computed availability.
  - Spec: §11.2. Acceptance: #16, #17 (read side).

- [x] **T11 Store open / close / info**
  - Depends on: T10
  - `POST /admin/store/open`: in one D1 batch set `is_open = 1`, clear
    closure fields, reset every active component and item to available.
  - `POST /admin/store/close`: validate reason chips (`Bahan habis`,
    `Istirahat`, `Acara keluarga`, `Lainnya`); note max 120 chars and
    required for `Lainnya`; reopen estimate max 60 chars. Closing never
    resets stock.
  - `PATCH /admin/store/info`: banner max 80 chars; empty clears it;
    never cleared automatically by open.
  - Every write also bumps `store_status.updated_at` / `updated_by`
    (`admin`) in the same batch.
  - Check: open after a ceker-off day shows ceker available again;
    close preserves a manually disabled drink.
  - Spec: §7.2, §9.3, §9.4. Acceptance: #13, #14, #15.

- [x] **T12 Component and item toggles**
  - Depends on: T10, T11
  - `PATCH /admin/components/:id` and `PATCH /admin/items/:id` with
    `{ available: boolean }`; unknown or inactive IDs return 404/409.
  - Toggles cascade through T06 computation; no per-item fan-out writes.
  - Check: mie off makes all four mie unavailable on the public API while
    ceker, pangsit, kerupuk, and drinks stay sellable; all-off state
    yields the "Semua menu habis" condition without closing the store.
  - Spec: §6.3, §9.2. Acceptance: #16, #17, #18 (server side).

## Milestone 4 — Customer frontend shell

- [x] **T13 Design system (CSS)**
  - Depends on: —
  - Implement DESIGN.md tokens and components in `public/assets/app.css`:
    ink/yellow/chili palette, halftone hero, hard shadows, Archivo Black +
    Plus Jakarta Sans self-hosted, buttons/status pill/cards/chips/inputs,
    44px customer targets, `prefers-reduced-motion`, safe-area insets.
  - Check: no purple/blue gradients anywhere; contrast ratios per
    DESIGN.md §10.
  - Spec: DESIGN.md §3, §5, §10.

- [x] **T14 Customer page shell and menu rendering**
  - Depends on: T07, T13
  - Build `public/index.html` + `public/assets/menu.js` per DESIGN.md §6.1:
    info banner, header (short brand on mobile), hero, closure panel,
    sections Mie / Tambahan / Minuman, "Cara pesan", footer.
  - Render everything from `GET /api/v1/menu`: status pill with
    "Diperbarui X lalu" from server timestamp, prices `Rp11.000` format,
    "Habis" badges, add buttons disabled when closed or `openForOrders`
    is false; menu and prices stay visible when closed.
  - Dynamic text via `textContent`, never `innerHTML` for server data.
  - Check at 360px: status, banner, three sections, prices, sold-out
    badges visible (acceptance #1); grep shows no hardcoded menu data.
  - Spec: §8.1, DESIGN.md §6.1. Acceptance: #1, #2, #18 (display).

## Milestone 5 — Cart

- [x] **T15 Cart model and limits**
  - Depends on: T14
  - Create `public/assets/cart.js`: line model per SPEC §8.2.
    - Mie: every add is a new line; line qty applies the same
      sayur/add-ons/note to each bowl; bakso add-on is per bowl (0–10).
    - Non-mie: merge by item ID.
    - Bakso never appears as a standalone line.
    - Limits: 10 per line, 10 per item across lines, 20 total units
      (sum of qty + qty × add-on portions); line total =
      qty × (price + portions × add-on price).
    - Sayur default on; forced off and disabled when the sayur component
      is unavailable. Per-bowl note max 100 chars.
    - Cart persists in `localStorage`.
  - Check: adding an 11th unit of one item and a 21st total unit are both
    blocked with a toast; line totals update live.
  - Spec: §8.2, §13. Acceptance: #3, #4, #5.

- [x] **T16 Cart drawer UI**
  - Depends on: T15
  - Bottom sheet on mobile / right panel on desktop per DESIGN.md §5.10:
    steppers, sayur chip, bakso stepper (per bowl), note input, remove,
    empty state, focus trap, Escape closes, keyboard stays reachable.
  - Fixed cart bar shows item count and total; hidden when cart is empty.
  - Check: full add → adjust → remove flow works one-handed at 360px.
  - Spec: DESIGN.md §5.9–§5.10, §6.1. Acceptance: #3, #4, #5 (UI side).

## Milestone 6 — Checkout and WhatsApp handoff

- [x] **T17 Checkout form**
  - Depends on: T16
  - Step 2 of the drawer ("Lengkapi & kirim"): name (2–20 chars, nickname
    allowed, letters/spaces/apostrophes/dots/hyphens only, no digits),
    a fixed "Pick up di warung" card (address + Maps when configured;
    no order-type choice), order note max 120 chars
    with helper "Jangan tulis alamat atau nomor HP di sini."
  - No phone, address, table, or schedule fields exist.
  - Check: digit-containing name is rejected inline; empty form cannot
    send.
  - Spec: §8.3, DESIGN.md §6.1. Acceptance: #6, #19.

- [x] **T18 Checkout re-validation**
  - Depends on: T07, T15, T17
  - On send: re-fetch `/api/v1/menu`, then validate status, availability,
    prices, limits, and no standalone add-on line.
    - Re-fetch failure: block, "Coba lagi", cart intact.
    - Just closed: block, show status + "Tanya warung" link.
    - Sold-out lines/add-ons: list them, offer "Bereskan pesanan".
    - Sayur just sold out: force bowls to tanpa sayur, show notice.
    - Recompute estimated total from fresh prices.
  - Check: toggle ceker off in `/kelola` while checkout is open, then
    send; order must not go through unchanged.
  - Spec: §8.4, §13. Acceptance: #7.

- [x] **T19 WhatsApp message, confirmation, ticket data**
  - Depends on: T18
  - Build message text exactly per §12.1 / §12.2 (QRIS and cash):
    greeting, `#CODE`, name, "Ambil: di warung", numbered lines with
    options and notes, estimated total, payment note. No emoji.
  - Client-generated 4-char code, alphabet excludes `0`, `O`, `1`, `I`;
    code and ticket payload go to `sessionStorage`; cart clears when the
    confirmation view appears.
  - Confirmation view: preview in `<pre>`, "Buka WhatsApp" primary
    (`https://wa.me/[WA_NUMBER]?text=` + `encodeURIComponent`, disabled
    when unconfigured), "Salin pesan" with clipboard fallback to manual
    selection.
  - Check: both templates match §12 byte-for-byte on a sample cart;
    copy works with clipboard permission denied.
  - Spec: §8.5, §8.6, §12. Acceptance: #8, #9.

## Milestone 7 — Ticket and payment pages

- [x] **T20 Ticket page (`/tiket`)**
  - Depends on: T19
  - `public/tiket.html` + `public/assets/tiket.js`: large code, name,
    items with sayur/add-ons/notes, estimated total, payment note, and the
    pickup card (address + "Buka Google Maps" only when configured; the
    card is hidden when neither is set).
  - Graceful empty state when no ticket exists in this tab; print styles.
  - Check: completes the flow from T19 with no server state involved.
  - Spec: §8.5, §8.8, DESIGN.md §6.2. Acceptance: #10.

- [x] **T21 Payment page (`/bayar`)**
  - Depends on: T13
  - `public/bayar.html`: static QRIS display, cash/transfer instructions,
    "Minta QRIS ke warung lewat WhatsApp" fallback when the image is absent.
  - No payment state, no amount input, no verification of any kind.
  - Check: page is useful with only the placeholder image state.
  - Spec: §8.7, DESIGN.md §6.4. Acceptance: payment path of #8–#10.

## Milestone 8 — `/kelola` frontend

- [x] **T22 PIN screens (setup / login / change PIN)**
  - Depends on: T09
  - `public/kelola.html` + `public/assets/kelola.js`: setup screen only
    while unconfigured, login, logout, change-PIN sheet (current + new +
    repeat), lockout message with remaining time, expired-session return
    to login.
  - All controls ≥56px; numeric PIN input; no autocomplete of secrets.
  - Check: cold start → setup → logged in; wrong PIN ×5 → locked message.
  - Spec: §9.1, DESIGN.md §6.3. Acceptance: #11, #12 (UI side).

- [x] **T23 Status, info, and stock cards**
  - Depends on: T11, T12, T22
  - Status card: big Buka/Tutup state, actor-aware subline, open
    confirmation ("Buka warung"), close dialog with reason chips,
    note, reopen estimate.
  - Info card: input max 80 with counter and preview, save/clear.
  - Stok bahan card: one row per component with switch, status text, and
    impact text (e.g. ceker cascade, sayur "Mie tetap dijual tanpa sayur");
    toggles apply immediately with an "Urungkan" toast.
  - Check: toggling ceker updates the customer page on next fetch with
    visible impact text before applying.
  - Spec: §9.2–§9.4, DESIGN.md §6.3. Acceptance: #13–#17 (UI side).

- [x] **T24 Item toggles, full list, and setup warnings**
  - Depends on: T23
  - "Menu tanpa stok bahan" card (kerupuk + drinks) with large switches.
  - Collapsible "Lihat status semua menu" listing every item's computed
    state and blocking reason.
  - Setup warnings when WA number / address are unconfigured; all-sold-out
    warning suggesting closure (never auto-close).
  - Check: drink toggle on `/kelola` reflects on `/` immediately.
  - Spec: §9.2, §9.5. Acceptance: #17, #18 (operator side).

## Milestone 9 — Assets and hardening

- [x] **T25 Static assets and fallbacks**
  - Depends on: T13
  - `bowl.svg` illustrated fallback, `favicon.svg` PB monogram,
    `hero.jpg` slot with graceful fallback when absent, `qris.png`
    handling per T21. No stock photos.
  - Check: deleting `hero.jpg` still renders an intentional hero.
  - Spec: DESIGN.md §9, OPERATIONS.md §2.8–§2.9.

- [x] **T26 Error pages and security hardening**
  - Depends on: T14, T20, T21, T22
  - `public/404.html` served via `not_found_handling`; security headers
    on HTML (CSP self-only, `nosniff`, `Referrer-Policy: same-origin`,
    `frame-ancestors 'none'`, HSTS on HTTPS); API stays `no-store`.
  - Confirm: prepared statements everywhere, no request-body logging of
    names/notes, no secrets in client code or `wrangler.jsonc`.
  - Check: headers present on `/`, `/kelola`, `/tiket`, `/bayar`;
    grep shows no interpolated SQL and no `innerHTML` on server data.
  - Spec: §14. Acceptance: #19.

## Milestone 10 — Verification and deploy prep

- [x] **T27 Full manual verification**
  - Depends on: T01–T26
  - `npm run check` passes (syntax of all Worker and frontend modules).
  - Run `wrangler dev`, walk SPEC §15 items 1–20 at 360px in a real
    mobile browser, plus the §13 edge-case table (limits, digit names,
    re-fetch failure, clipboard failure, stale status, all-sold-out).
  - Check surface / `kelola` one-handed with 56px targets.
  - Spec: §13, §15. Acceptance: #20.

- [ ] **T28 Remote deploy runbook rehearsal**
  - Depends on: T27
  - Follow OPERATIONS.md §2 end to end: create D1, apply migrations
    remote, `menu:sync:remote`, deploy, claim the PIN immediately,
    confirm `mapsConfigured: true` from the configured value.
  - Real `[WA_NUMBER]`, `[STALL_ADDRESS]`, QRIS image, and hero photo are
    swapped in when supplied, then redeployed.
  - Check: deployed `/api/v1/menu` matches local behavior; `/kelola`
    login persists across a reload.
  - Spec: OPERATIONS.md §2. Acceptance: #20 (deployed).

## Traceability: acceptance criteria → tasks

| SPEC §15 | Tasks |
|---|---|
| 1. Mobile status/menu visibility | T07, T14 |
| 2. API-only rendering, nothing hardcoded | T04, T07, T14 |
| 3. Mie options and line totals | T15, T16 |
| 4. Standalone items and drinks | T15, T16 |
| 5. Quantity limits 10 / 20 | T15, T16 |
| 6. Checkout fields only | T17 |
| 7. Checkout re-validation | T18 |
| 8. WhatsApp message content | T19 |
| 9. Confirmation + copy fallback | T19 |
| 10. Ticket page | T20 |
| 11. PIN lifecycle and 7-day session | T08, T09, T22 |
| 12. Rate limit 5 / 15 min | T08, T22 |
| 13. Open/close with reason etc. | T11, T23 |
| 14. Open resets, close preserves | T11 |
| 15. Info banner 80 chars | T11, T23 |
| 16. Component cascade | T06, T10, T12, T23 |
| 17. Items without components | T12, T24 |
| 18. All sold out: banner, no auto-close | T06, T12, T14, T24 |
| 19. No PII collected or stored | T08, T17, T26 |
| 20. `npm run check` + mobile verification | T27, T28 |

## Deferred — Phase 2 (documented, do not build in Phase 1)

Per AGENTS.md §3 and SPEC §16. Start only when a task explicitly moves
the project to Phase 2:

- Scoped bot token API (`/api/v1/bot/*`) per ADR-0008.
- Normalized inbound command endpoint and Hermes relay (Phase 2a).
- `menu_aliases` free-text parsing and optional `order_drafts` (Phase 2b).
- WhatsApp gateway/provider selection; Hermes local vs small VPS.
- Future menu additions ("tambah mie", "telur") via `menu.json`, not code.
