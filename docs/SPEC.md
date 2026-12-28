# SPEC — Mie Ayam Bakso Ceker Pak Bonci

Status: Phase 1 implemented. Verified locally; deploy pending real values.
Last updated: 2026-12-28.

## 1. Summary

A mobile-first web app for a small street-food warung in Indonesia. It answers three questions before a customer messages the warung:

1. Is the warung open right now?
2. Is the item I want still available?
3. What is the estimated total?

Customers build a cart, pay by static QRIS, and send one structured WhatsApp message, then attach the payment screenshot in the same chat. Everyone picks up at the warung and gives their name. The warung confirms availability and the final total in WhatsApp. Cash and dine-in are walk-in only. There is no payment gateway and no order database.

The operator uses `/kelola` to open/close the warung, announce temporary closures, and toggle component-level stock. Auto hours also open the warung at 10.00 WIB and close it at 17.00 WIB Monday–Saturday by default (Sunday stays closed); the operator can turn them off or override them at any time (ADR-0015). The main cook does not use a smartphone; the operator (son first, then mother) acts as the dispatcher.

## 2. Goals

- Show live open/closed status, closure reason, reopen estimate, and an info banner.
- Show live menu availability without hardcoding anything in the frontend.
- Let a customer build an order in under 60 seconds on a phone.
- Send a structured, readable WhatsApp message with code, name, items, options, notes, and estimated total.
- Let the operator update status and stock in under 5 seconds per action, with large touch targets.
- Keep the system small enough for one person to maintain and cheap enough for the Cloudflare free tier.
- Avoid storing customer PII.

## 3. Non-goals

- No GrabFood, GoFood, or other marketplace integration.
- No payment gateway, webhook, reconciliation, or payment state.
- No customer accounts, login, order history, or loyalty.
- No orders table, order lifecycle, kitchen display, or reservations.
- No integer stock counts or automatic stock decrement.
- No configurable weekly schedule, holiday calendar, or non-overridable timer. Auto hours (10.00–17.00 WIB Monday–Saturday; Sunday skipped in code) are opt-out and the operator can always override them (ADR-0015).
- No microservices, Redis, queues, or complex RBAC; only the two cron triggers for auto hours (Monday–Saturday, ADR-0015).
- No analytics dashboard.
- No customer phone number, street address, bank account, or full name.
- No dine-in checkout or table numbers.
- No autonomous WhatsApp bot in Phase 1.

## 4. Personas and roles

| Role | Description | Needs |
|---|---|---|
| Customer | Local customer on a phone, often in a hurry. | Status, stock, price, fast order, clear pickup instructions. |
| Operator (son) | Sets up the system, handles WhatsApp first, trains mother. | Simple admin, easy menu updates, low maintenance. |
| Operator (mother) | Non-technical, uses one phone, handles rush hour. | Huge buttons, no jargon, forgiving UI, persistent login. |
| Cook (father, 64) | Does not use a smartphone. | Receives verbal order + code/name from the operator; no app usage. |

## 5. Glossary

| Term | Meaning |
|---|---|
| Warung | The physical food stall. |
| Store status | Open or closed, with optional closure reason, note, and reopen estimate. |
| Component | A stock unit: mie, ayam, bakso, ceker, pangsit, sayur. |
| Menu item | A sellable item: the four mie, ceker, pangsit, bakso add-on, kerupuk, drinks. |
| Required component | If unavailable, the menu item is not sellable. |
| Optional component | Does not block the item; sayur is optional for all mie. |
| Add-on | Bakso only. Attached to a bowl, not a separate cart line. |
| Standalone | Ceker, pangsit, kerupuk: ordered as their own line. |
| Pickup | The only order type: the customer orders online and collects at the warung, giving their name. |
| Dine-in | Walk-in only. Not part of online checkout. |
| Ticket | Customer-facing page showing the order code, items, and total to show at the warung. |
| Info banner | One optional 80-character announcement shown above the menu, even when open. |
| Auto hours | Automatic open at 10.00 WIB and close at 17.00 WIB Monday–Saturday via Cloudflare cron; Sunday skipped in code (closed by default); on by default and toggleable in `/kelola` (ADR-0015). |
| Hold | A manual close before 10.00 WIB skips that same day's automatic open (Monday–Saturday; Sunday has no automatic open). |

## 6. Menu and stock model

### 6.1 Components

| ID | Label | Required by | Notes |
|---|---|---|---|
| `mie` | Mie | All four mie | If out, all mie are unavailable. |
| `ayam` | Ayam | All four mie | If out, all mie are unavailable. |
| `bakso` | Bakso | Mie Ayam Bakso, Mie Ayam Bakso Ceker, Bakso add-on | If out, those items are unavailable. |
| `ceker` | Ceker | Mie Ayam Ceker, Mie Ayam Bakso Ceker, Ceker | If out, those items are unavailable. |
| `pangsit` | Pangsit | Pangsit | If out, pangsit is unavailable. |
| `sayur` | Sayur | None (optional) | If out, mie still sells; sayur toggle is disabled. |

### 6.2 Menu items

Prices are in rupiah and confirmed by the owner.

| ID | Name | Price | Category | Required components | Optional | Add-on? |
|---|---|---:|---|---|---|---|
| `mie-ayam` | Mie Ayam Biasa | 11,000 | menu | mie, ayam | sayur | no |
| `mie-ayam-bakso` | Mie Ayam Bakso | 11,000 | menu | mie, ayam, bakso | sayur | no |
| `mie-ayam-ceker` | Mie Ayam Ceker | 11,000 | menu | mie, ayam, ceker | sayur | no |
| `mie-ayam-bakso-ceker` | Mie Ayam Bakso Ceker | 12,000 | menu | mie, ayam, bakso, ceker | sayur | no |
| `ceker` | Ceker | 6,000 | tambahan | ceker | — | no, standalone |
| `pangsit` | Pangsit | 2,000 | tambahan | pangsit | — | no, standalone |
| `bakso` | Bakso | 3,000 | tambahan | bakso | — | yes, bowl add-on |
| `kerupuk` | Kerupuk | 2,000 | tambahan | none | — | no, standalone |
| `es-teh` | Es Teh | 3,000 | minuman | none | — | no |
| `es-jeruk` | Es Jeruk | 5,000 | minuman | none | — | no |
| `teh-hangat` | Teh Hangat | 3,000 | minuman | none | — | no |
| `jeruk-hangat` | Jeruk Hangat | 5,000 | minuman | none | — | no |

Assumptions confirmed during grilling:

- Ceker Rp6.000 is a separate portion. It can be ordered alone.
- Pangsit and kerupuk are separate portions.
- Bakso Rp3.000 is an add-on attached to a bowl, not a standalone line.
- There is no “tambah mie” or “telur” item.
- All four mie require mie + ayam. If either is out, all four mie are unavailable.

### 6.3 Availability rules

An item is sellable when all of these are true:

1. `menu_items.is_active = 1` — the item exists in the current menu.
2. `menu_items.is_available = 1` — the operator has not manually disabled it.
3. Every required component has `components.is_active = 1` and `components.is_available = 1`.

Optional components do not affect sellability. If sayur is unavailable or inactive:

- The mie item remains sellable.
- The “Pakai sayur” toggle is disabled and forced off.
- Checkout notes that the order will be made without sayur.

Component cascading examples:

| Action | Effect |
|---|---|
| Ceker out | Mie Ayam Ceker, Mie Ayam Bakso Ceker, and Ceker are unavailable. Other mie and drinks still sell. |
| Bakso out | Mie Ayam Bakso, Mie Ayam Bakso Ceker, and the Bakso add-on are unavailable. |
| Mie out | All four mie are unavailable. Ceker, pangsit, kerupuk, and drinks still sell. |
| Sayur out | All mie still sell; sayur toggle is disabled. |
| All items unavailable | Banner “Semua menu habis”; checkout blocked. The warung stays open until the operator closes it. |

The operator never toggles each affected item manually. One component toggle cascades.

### 6.4 Menu source of truth

- `menu.json` is the source of truth for menu structure: component definitions, item-component links, add-on flags, and sort order. It also seeds item content (names, descriptions, prices, categories, `imageUrl`).
- `npm run menu:sync` validates `menu.json` and upserts it into D1. On rows that already exist it refreshes structure only and preserves editor-owned content (`name`, `description`, `price`, `category`, `image_url`) and `is_available` (ADR-0010).
- D1 is the runtime source of truth for item content and for current availability and store status. The `/kelola` editor edits content, visibility, and images directly.
- Removing an item from `menu.json` marks it inactive; it does not delete history.
- New components and items are inserted with `is_available = 1`. The next “Buka warung” also resets them.
- Removing a component marks it inactive. Required links to an inactive component make the item unsellable; optional links are treated as unavailable and do not block.
- Item photos are uploaded to R2 (`MEDIA` bucket) and served from `/media/*`; the static files under `public/assets/menu/` are the graceful fallback until real uploads replace them (ADR-0010).

Shape of `menu.json`:

```json
{
  "components": [
    { "id": "mie", "name": "Mie", "sortOrder": 1 },
    { "id": "ayam", "name": "Ayam", "sortOrder": 2 },
    { "id": "bakso", "name": "Bakso", "sortOrder": 3 },
    { "id": "ceker", "name": "Ceker", "sortOrder": 4 },
    { "id": "pangsit", "name": "Pangsit", "sortOrder": 5 },
    { "id": "sayur", "name": "Sayur", "sortOrder": 6 }
  ],
  "items": [
    {
      "id": "mie-ayam",
      "name": "Mie Ayam Biasa",
      "description": "Mie lembut, ayam gurih, kuah kaldu panas.",
      "price": 11000,
      "category": "menu",
      "isAddon": false,
      "imageUrl": "/assets/menu/mie-ayam.jpg",
      "sortOrder": 1,
      "components": [
        { "id": "mie", "optional": false },
        { "id": "ayam", "optional": false },
        { "id": "sayur", "optional": true }
      ]
    }
  ]
}
```

`sortOrder` controls display order within a category. Components with no `sortOrder` fall back to name order. The sync script owns IDs; renaming an ID is a removal plus an addition.

## 7. Store status

### 7.1 Fields

| Field | Type | Rules |
|---|---|---|
| `is_open` | boolean | Set by the operator or by auto hours (actor `schedule`). Default closed. See §7.2 and ADR-0015. |
| `closure_reason` | text | Required when closed by the operator: `Bahan habis`, `Istirahat`, `Acara keluarga`, `Lainnya`. Auto hours set `Sudah lewat jam buka`. Null only in the initial seeded state. |
| `closure_note` | text | Optional, max 120 chars. Required when reason is `Lainnya`. Auto hours set null. |
| `reopen_estimate` | text | Optional, max 60 chars. Free text, e.g. “Besok pagi, sekitar jam 10”. Auto hours set `Besok, 10.00` (a Saturday close sets `Senin, 10.00`). |
| `info` | text | Optional, max 80 chars. Shown as a banner even when open. Separate from closure. |
| `updated_at` | ISO timestamp | Set on every status/stock/info write. |
| `updated_by` | text | `system`, `admin`, `schedule`, later `bot`. |

### 7.2 Transitions

**Open**

- Operator taps “Buka warung”.
- Confirmation: “Buka warung dan reset semua stok ke Tersedia?”
- On confirm:
  - `is_open = 1`.
  - Clear `closure_reason`, `closure_note`, `reopen_estimate`.
  - Set every active component and active menu item to `is_available = 1`.
  - Set `updated_at` and `updated_by = 'admin'` on every changed row and on `store_status`.
  - Clear any auto-hours hold (`settings.auto_hold_date` empty).
- `info` is not cleared automatically. The operator can clear it separately.
- The same writes run when auto hours open the warung at 10.00 WIB Monday–Saturday, with `updated_by = 'schedule'` (ADR-0015).

**Close**

- Operator taps “Tutup warung”.
- Dialog: reason chip, optional note, optional reopen estimate.
- On confirm:
  - `is_open = 0`.
  - Save reason, note, estimate.
  - Do **not** reset stock.
  - Set `updated_at`, `updated_by = 'admin'`.
  - If the close happens before 10.00 WIB, set `settings.auto_hold_date` to that WIB date (ADR-0015). A Sunday hold date has no automatic open to hold; the Sunday cron skips before hold cleanup, so it is cleared as stale on Monday.

**Info**

- Operator edits the info field.
- Max 80 chars.
- Empty value clears the banner.
- Does not change `is_open`.

**Auto hours (ADR-0015)**

- On by default: `settings.auto_hours` missing or not `'0'`. Toggled in `/kelola` via `PATCH /api/v1/admin/store/schedule`; turning auto back on clears any hold.
- Two Cloudflare cron triggers in `wrangler.jsonc` (`src/schedule.js`): `0 3 * * 1-6` = 10.00 WIB open, `0 10 * * 1-6` = 17.00 WIB close, Monday–Saturday WIB. WIB is UTC+7 with no DST; 03:00 and 10:00 UTC fall on the same WIB calendar date, so UTC day-of-week 1–6 is Monday–Saturday in WIB. Both boundaries are plain arithmetic on the UTC timestamp.
- The Worker `scheduled(event, env, ctx)` handler calls `runSchedule` and logs `schedule` or `schedule_error`.
- Both crons do nothing while auto is off (`{ action: 'skipped', reason: 'auto_off' }`), checked first.
- Sunday guard: `isOpenDay(now)` is false on Sunday WIB (`wibWeekday(now) === 0`), and `runSchedule` returns `{ action: 'skipped', reason: 'sunday' }` for both intents — no open, no auto-close, no hold writes, no store writes. The warung stays closed on Sunday unless the operator opens it manually.
- Open cron (Monday–Saturday): skips if the day is held; no-op if already open; otherwise opens with actor `schedule` — clears the closure fields, resets every active component and active item to available, and sets `updated_at` / `updated_by = 'schedule'` on each changed row.
- Close cron (Monday–Saturday): no-op if already closed; otherwise closes with actor `schedule`, `closure_reason = 'Sudah lewat jam buka'`, `closure_note = null`, and `reopen_estimate = 'Besok, 10.00'`, except a Saturday close sets `reopen_estimate = 'Senin, 10.00'` (`reopenNoteForClose(now)`). Stock is preserved, exactly like a manual close.
- Manual control always wins. A manual open (`POST /api/v1/admin/store/open`) clears any hold. A manual close before 10.00 WIB sets `settings.auto_hold_date` to that WIB date (`YYYY-MM-DD`); the 10.00 open for that same WIB date is skipped and the hold is cleared. A manual close at or after 10.00 WIB sets no hold. A hold whose date is not today is stale and is cleared on the next non-Sunday cron run.
- With auto off, both crons do nothing; the operator opens and closes manually as before.

### 7.3 Display rules

- Store status is always visible on the customer page: pill, closure panel, and last-update time.
- When closed:
  - Menu and prices remain visible.
  - “Tambah” buttons are disabled.
  - Checkout is blocked.
  - The human reason is shown in the hero status line and the closure panel: the note when the reason is `Lainnya`, otherwise the reason label plus the note when present. The raw `Lainnya` label is never shown to customers on its own.
  - The reopen estimate is shown as “Buka lagi: …” under the hero status line and in the closure panel.
  - A “Tanya warung” WhatsApp link is available.
- When closed by auto hours: the status line and closure panel show `Sudah lewat jam buka` and `Buka lagi: Besok, 10.00` (or `Buka lagi: Senin, 10.00` after the Saturday close); the hero status line reads `Tutup · Sudah lewat jam buka`.
- When open but all items are unavailable:
  - Show “Semua menu habis”.
  - Disable checkout.
  - Keep the warung open; the operator may close it manually.
- Status timestamp is shown as “Diperbarui X lalu”. There is no stale-status warning threshold; the timestamp is the warning. While closed, the timestamp lives in the closure panel and the hero keeps the reason and reopen estimate.
- Initial seeded state: the warung starts closed with no closure reason, note, or estimate. The customer page shows the generic “Warung sedang tutup” panel without a reason. The operator's first “Buka warung” starts normal operation.

## 8. Customer experience

### 8.1 Entry and browsing

- `GET /` loads the menu page.
- The page fetches `/api/v1/menu` on load, on visibility change, and every 60 seconds while visible. Background refreshes update status and availability without clearing the cart.
- Sections: **Mie**, **Tambahan**, **Minuman**. The internal category key for mie is `menu`.
- The four mie are shown as individual cards, not a build-your-own builder.
- Bakso is shown in **Tambahan** as an add-on with a note that it is attached to a bowl. It is not a standalone line.
- Ceker, pangsit, and kerupuk are normal standalone cards.
- Each card shows the item preview photo when the item has an `imageUrl`, then name, description, price, and availability. A missing or broken image falls back to the illustrated bowl in the thumbnail frame; an item without `imageUrl` renders as a text-only card (see ADR-0009).
- Sold-out cards show a “Habis” stamp and a disabled button.
- No prices or menu names are hardcoded in HTML.

### 8.2 Cart rules

| Rule | Value |
|---|---|
| Max quantity per line | 10 |
| Max quantity per item across lines | 10 (sum of all lines with the same `itemId`) |
| Max total units | 20 |
| Unit definition | One bowl, one standalone item, or one add-on portion. |
| Total units formula | Sum of line `qty` + sum of (`qty` × add-on portions) across lines. |
| Mie lines | Each add creates a new line, so sayur, add-ons, and note can differ between bowls. The line quantity applies the same options to every bowl in that line; it does not merge separate adds. |
| Non-mie lines | Merge by item ID when there is no per-line customization. At the per-item cap, further adds are blocked. |
| Sayur | Per bowl, default on. Toggle “Pakai sayur” / “Tanpa sayur”. |
| Bakso add-on | Per bowl, 0–10 portions. Total add-on portions for a line = line `qty` × portions per bowl. |
| Line total | `qty` × item price + `qty` × add-on portions × add-on price. |
| Standalone add-on | Invalid. Bakso only appears in `addons`, never as its own cart line. |
| Per-bowl note | Optional, max 100 chars. |
| Order note | Optional, max 120 chars, applies to the whole order. |
| Persistence | Cart in `localStorage`; no server cart. |

The cart line model:

```json
{
  "uid": "client-generated",
  "itemId": "mie-ayam-bakso-ceker",
  "qty": 1,
  "sayur": true,
  "addons": { "bakso": 1 },
  "note": "Kuah agak banyak"
}
```

Standalone lines omit `sayur` and `addons`. `addons` stores portions per bowl; the line total multiplies by `qty`.

### 8.3 Checkout

Checkout asks only for:

1. **Nama** — required, 2–20 chars, nickname allowed. Letters, spaces, apostrophes, dots, and hyphens only; no digits, so a phone number cannot be entered here. The customer says this name at the warung.
2. **Pick up di warung** — fixed, not a choice. The card shows the warung address and a Maps link when the operator has set them.
3. **Catatan pesanan** — optional, max 120 chars. Helper: “Jangan tulis alamat atau nomor HP di sini.”

There is no order-type choice. Pickup is the only online order.

Checkout does **not** ask for:

- Phone number.
- Customer address.
- Bank account.
- Table number.
- Pickup time or scheduled slot.
- Dine-in.

Dine-in is walk-in only. The customer checks the menu/stock and comes to the warung.

### 8.4 Checkout re-validation

On “Lanjut bayar”:

1. Re-fetch `/api/v1/menu`.
2. Validate store status, item availability, component availability, prices, quantity limits, and that no add-on item appears as a standalone line.
3. If the re-fetch fails, block checkout and offer “Coba lagi”; keep the cart intact.
4. If the store just closed:
   - Block checkout.
   - Show the current status and a “Tanya warung” link.
5. If items or add-ons just sold out:
   - List the affected lines.
   - Offer “Hapus yang habis” to remove unavailable lines and zero unavailable add-ons.
   - Do not silently send an order with unavailable items.
6. If sayur just sold out:
   - Force the affected bowls to “tanpa sayur”.
   - Show a notice; no confirmation needed.
7. Recompute the estimated total from fresh prices.
8. If valid, keep the nickname and note and open the payment step (§8.8).

The final send step does not re-fetch: stock changed while the customer paid is confirmed by the warung in WhatsApp, which is already the contract. Re-validation happens when the customer leaves the name step.

### 8.5 Order code and ticket

- A 4-character code is generated in the browser at checkout, e.g. `#A7K2`.
- Alphabet excludes ambiguous characters: no `0`, `O`, `1`, `I`.
- The code is not stored in D1.
- The code appears in the WhatsApp message and on the ticket.
- The ticket is stored in `sessionStorage` and shown at `/tiket`.
- The cart is cleared when the confirmation view is shown; the ticket remains. “Pesan lagi” returns to an empty cart.
- The ticket contains: code, nickname, “Pick up di warung”, created time, item lines, sayur, add-ons, notes, estimated total, payment note, and the warung address with a Maps link when configured.
- The ticket says: “Tunjukkan halaman ini ke warung.”
- The ticket is readable at arm's length: large code, large item text.

### 8.6 WhatsApp handoff

- The primary action on the confirmation step is a `wa.me` link labelled “Kirim ke WhatsApp”. It opens the warung's chat with the full order message already in the composer. One tap, and the chat is the right one because the number is in the link.
- The app does not attach the proof. It cannot: a `wa.me` link carries text only, and the Web Share API is forbidden from choosing a target, so “open WhatsApp at this chat with this file” is not expressible.
- The confirmation step tells the customer to attach the screenshot in that same chat. It does not name a control (clip icon, plus menu, share sheet): the attach affordance sits in a different place on Android, iPhone, and WhatsApp Web, so any named button is wrong on two of the three.
- The step makes no claim about order state: no check icon, no “siap” badge, no progress bar. The app does not track an order, so the heading is “Lanjut di WhatsApp” and the subcopy says that replies arrive in that chat and that the code identifies the order.
- Encode the entire message with `encodeURIComponent`; the `#` in the order code must become `%23`, and newlines must survive.
- The message is folded into a collapsed `<details>` on the confirmation step, so the screen keeps one primary action.
- “Salin pesan” is a text link, not a button, and copies the exact message for in-app browsers where `wa.me` fails.
- The WhatsApp action is disabled if `WA_NUMBER` is not configured; the copy link remains.
- The order is **not** considered sent until the customer presses Send inside WhatsApp. The UI must say this explicitly.
- The warung replies with availability and the final total.

### 8.7 Payment

- Methods: static QRIS is the only online method. Cash and dine-in are walk-in only: the customer comes to the warung and orders at the counter.
- The payment step shows the QRIS image from `/media/*` (uploaded in `/kelola`) and the estimated total. “Simpan gambar QRIS” downloads it so the customer can open it inside a banking app on the same phone.
- When no QRIS has been uploaded, the step says so, tells the customer the warung will send the QRIS in WhatsApp, and allows the order without a wait.
- The customer takes the screenshot with their own phone and attaches it in WhatsApp. The app never receives, decodes, re-encodes, or reads the file. There is no file input on the payment step.
- Nothing is uploaded. No Worker route, R2 object, D1 column, or log line ever receives an image, because none is ever handled.
- `/bayar` stays as the instructions page reached from the ticket; it shows the same QRIS and links to WhatsApp.
- No payment state is stored in the app. The operator verifies payment by reading the WhatsApp message and the attached screenshot.

### 8.8 Payment step

1. The customer enters a nickname and optional note, then taps “Lanjut bayar”.
2. The app re-validates (§8.4) and opens the payment step with the QRIS and the estimated total.
3. The next action is disabled and counts down from 5 seconds. The lock is pacing, not verification: it stops a double tap and makes the customer look at the QRIS and the amount. It runs once per order, does not restart when the customer goes back a step, pauses when the drawer closes, and is skipped when no QRIS is configured.
4. When the countdown ends the button becomes “Lanjut ke WhatsApp”. The customer scans, pays the estimated total with any bank or wallet app, and saves a screenshot.
5. The button builds the order code, the message, and the ticket snapshot, then opens the confirmation step.
6. The confirmation opens the warung's WhatsApp chat with the message ready. The customer presses Send, then attaches the screenshot in the same chat.
7. The warung checks stock, the final total, and the screenshot, then replies.
8. The customer picks up at the warung and gives the nickname or shows the ticket.

The app does not verify payments, calculate change, or track pickup status. It also cannot guarantee that the screenshot was sent; the operator asks for it if it does not arrive.

### 8.9 Search visibility

- Only `/` is indexable and canonical. `/bayar` stays indexable with a canonical link to `https://mieayampbonci.ravlyr.my.id/bayar`. `/kelola`, `/tiket`, `/poster.html`, and `404.html` keep `meta robots noindex`.
- Canonical origin is `SITE_URL` (`https://mieayampbonci.ravlyr.my.id`, stored in `wrangler.jsonc` `vars`). On GET/HEAD, any `*.workers.dev` host 301s to `SITE_URL + pathname + search`, and `/index.html` 301s to `/`.
- `public/robots.txt` allows all paths except `/api/` and `/kelola` and points to `https://mieayampbonci.ravlyr.my.id/sitemap.xml`. `public/sitemap.xml` lists only `/` (`lastmod` 2026-12-22, weekly, priority 1.0).
- Homepage head carries title, meta description, `<link rel="canonical">`, Open Graph tags (`og:type`, `og:site_name`, `og:locale`, `og:title`, `og:description`, `og:url`, `og:image`, `og:image:width`, `og:image:height`, `og:image:alt`), and Twitter card tags (`twitter:card`, `twitter:title`, `twitter:description`, `twitter:image`). The description tags say “Buka Senin–Sabtu, 10.00–17.00”.
- On GET `/`, the Worker injects a schema.org `Restaurant` JSON-LD block from `src/seo.js` at the `<!--seo:jsonld-->` marker (ADR-0016). Fields come from D1 contact and media settings plus deployment config via `getPublicConfig`: `name`, `alternateName`, `url`, `image` (uploaded hero URL or static fallback), `description` (“Buka Senin–Sabtu, 10.00–17.00”), `servesCuisine`, `priceRange`, `currenciesAccepted`, `paymentAccepted`, `geo` and `sameAs` (constants from the Google Maps listing and official Instagram), `hasMenu`, `openingHoursSpecification` (10:00–17:00 Monday–Saturday; no Sunday), `areaServed`, plus `address`, `telephone`, and `hasMap` only when configured. Every `<` is escaped as `\u003c`. The same pass fills the footer address paragraph for non-JS crawlers. If the D1 lookup fails, the static page is served without JSON-LD.
- The homepage response is `Cache-Control: no-cache` without `ETag` or `Content-Length`; the strict CSP is unchanged.

## 9. Operator experience (`/kelola`)

### 9.1 Authentication

- First visit: create a 6-digit PIN. Setup is available only while no PIN exists.
- Reject trivial PINs: all identical digits, `123456`, and ascending/descending sequences.
- Later visits: enter the PIN.
- Session: HttpOnly cookie, 7 days, path `/api/v1/admin`.
- Logout button always available. Logout clears the cookie and rotates the session secret, so the old token cannot be replayed.
- Change PIN requires the current PIN and a new PIN; changing the PIN rotates the session secret and invalidates all other sessions.
- Rate limit: 5 failed attempts per 15 minutes per IP. Lockout: 15 minutes. The counter is updated atomically, so parallel requests cannot exceed the budget. Wrong current PINs on the change-PIN form use a separate `pin:<ip>` bucket with the same limit. Expired windows reset on the next attempt; rows older than 24 hours can be pruned opportunistically.
- The rate-limit key is `CF-Connecting-IP` only when Cloudflare populated `request.cf`; otherwise all requests share the `local` bucket.
- No accounts, usernames, roles, or per-person permissions. `updated_by` is `admin` for all operator actions.
- Deploy and set the PIN immediately. Until it is set, anyone who finds `/kelola` can claim it. The URL is not a secret.

### 9.2 Dashboard

The dashboard contains five cards:

1. **Status warung**
   - Big state: “Warung buka” or “Warung tutup”.
   - Last update time and actor (`admin`; `schedule` renders as “jadwal”; `bot`; `system`/`menu-sync` as “sistem”).
   - Primary button: “Tutup warung” or “Buka warung”.
   - When closed: reason, note, reopen estimate.
   - Schedule row (ADR-0015): title “Jam otomatis 10.00–17.00”; toggle button “Matikan jam otomatis” / “Nyalakan jam otomatis” (`btn-lg`, ≥ 56 px). Note line, in priority order: auto off → “Warung cuma buka dan tutup kalau kamu tekan sendiri.”; auto on, closed, and the hold date is today → “Kamu tutup manual tadi pagi. Buka otomatis hari ini dilewati, besok jalan lagi.”; auto on, closed, and today is Sunday WIB → “Hari Minggu warung libur. Buka lagi Senin jam 10.00.”; otherwise (including when the warung is open on Sunday) → “Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.”
   - Toggling calls `PATCH /api/v1/admin/store/schedule` and shows toast “Jam otomatis nyala. Senin–Sabtu, buka 10.00, tutup 17.00.” or “Jam otomatis dimatikan.”; on failure “Gagal mengubah jam otomatis. Coba lagi.” No confirmation dialog: the toggle is reversible.
2. **Kontak warung** (ADR-0011)
   - Address textarea, max 160 chars, prefilled with the stored value or the deployment default.
   - WhatsApp number input. Accepts `08…`, `62…`, `+62 …`, or `8…`, and is saved as `62…` digits.
   - Save button. Validation errors appear inline (invalid number, address too long); no redeploy, no menu sync.
   - Clearing either field saves an empty value, which hides the address in the footer/ticket or disables the `wa.me` links.
3. **Info**
   - One text input, max 80 chars.
   - Save and clear buttons.
   - Preview: the text itself, or “Belum ada info di atas menu.” when empty.
4. **Stok bahan**
   - One row per component: Mie, Ayam, Bakso, Ceker, Pangsit, Sayur.
   - Large switch per row.
   - Impact text: which items will be affected.
   - Example: “Ceker habis → Mie Ayam Ceker, Mie Ayam Bakso Ceker, Ceker ikut habis.”
   - Toggle applies immediately; toast confirms with an “Urungkan” action.
5. **Menu tanpa stok bahan**
   - Kerupuk and all drinks.
   - Large switch per item.
   - These items have no component dependency, so they need their own toggle.

A collapsible “Lihat status semua menu” section lists every item with Tersedia/Habis and the reason (e.g., “Ceker habis”).

### 9.3 Close dialog

- Reason chips: Bahan habis, Istirahat, Acara keluarga, Lainnya.
- Note: optional, max 120 chars; required if Lainnya, and shown to customers as the closure reason.
- Reopen estimate: optional, max 60 chars; shown as “Buka lagi: …” while closed.
- Confirm button: “Tutup warung”.
- Cancel returns without changes.

### 9.4 Open confirmation

- Title: “Buka warung?”.
- Copy: “Saat warung dibuka, semua stok bahan dan menu otomatis tersedia lagi. Pastikan bahan hari ini sudah siap.”
- Confirm button: “Buka warung”.
- Cancel returns without changes.

### 9.5 Menu editor

The dashboard contains a sixth card, **Menu dan harga** (ADR-0010):

- One row per item (including hidden ones): photo thumbnail + “Ganti foto”
  upload, name, description (max 160 chars), price, category (Mie /
  Tambahan / Minuman), component links with a per-link “boleh tidak
  pakai” (optional) checkbox — only `sayur` may be optional — and
  Simpan / Sembunyikan-Tampilkan / Hapus actions.
- Save writes name, description, price, category, and links in D1 and
  bumps `updated_at` / `updated_by = 'admin'`; the customer page picks
  the change up on its next refresh (≤ 60 s).
- Visibility toggles `is_active`; hidden items leave the public menu
  immediately but stay editable here. Delete is hard: row + links +
  R2 object are removed, so a later sync cannot resurrect it.
- “Tambah menu baru” creates an item by short id (required, immutable),
  name, price, category, and description. “Bahan baru” creates a
  component. New items start available and visible.
- Photo uploads (per item, plus the hero and QRIS slots in the same
  card) are prepared on the device first: the operator rotates, zooms,
  and pans inside a fixed crop frame, and the browser re-encodes to
  WebP (PNG for QRIS) at the highest quality that fits under the cap.
  The prepared blob then goes to R2 under
  `menu/<item-id>-<version>.ext`. The server validates by magic bytes
  (JPEG/PNG/WebP), size ≤ 2 MB, dimensions ≤ 2000 px; client filename
  and Content-Type are ignored. The new
  `/media/...` URL is stored on the row and the old R2 object is
  deleted best-effort. `GET /media/*` is served by the Worker from R2,
  falling back to the static placeholder assets when no object exists.

### 9.6 What `/kelola` does not do

- No component definition editor beyond “add”: renaming or deleting a
  component stays a `menu.json` + sync job (it would break the stock
  cascade silently).
- No order list.
- No analytics.
- No customer data.

Structural changes (components, links, add-on flag) still go through
`menu.json` + `npm run menu:sync`; content and photos are edited in
`/kelola`.

## 10. Data model

### 10.1 Tables

**`components`**

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | `mie`, `ayam`, `bakso`, `ceker`, `pangsit`, `sayur` |
| `name` | TEXT NOT NULL | Display label |
| `is_available` | INTEGER 0/1 | Daily stock |
| `is_active` | INTEGER 0/1 | Exists in current menu |
| `sort_order` | INTEGER | Display order |
| `updated_at` | TEXT | ISO timestamp |
| `updated_by` | TEXT | `system`, `admin`, `menu-sync`, `schedule`, later `bot` |

**`menu_items`**

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT PK | Kebab-case, e.g. `mie-ayam-bakso-ceker` |
| `name` | TEXT NOT NULL | Display name |
| `description` | TEXT | Short appetizing description |
| `price` | INTEGER | Rupiah, no decimals |
| `category` | TEXT | `menu`, `tambahan`, `minuman` |
| `is_addon` | INTEGER 0/1 | Bakso only |
| `image_url` | TEXT | Nullable; preview path. `/media/menu/<id>-<version>.ext` (R2, editor uploads) or a static fallback path under `/assets/menu/` (seeded from `menu.json`, ADR-0010) |
| `is_available` | INTEGER 0/1 | Manual item-level stock |
| `is_active` | INTEGER 0/1 | Exists in current menu |
| `sort_order` | INTEGER | Display order |
| `updated_at` | TEXT | ISO timestamp |
| `updated_by` | TEXT | Same convention |

**`menu_item_components`**

| Column | Type | Notes |
|---|---|---|
| `menu_item_id` | TEXT FK | `menu_items.id` |
| `component_id` | TEXT FK | `components.id` |
| `is_optional` | INTEGER 0/1 | Sayur is optional for all mie |
| PK | (`menu_item_id`, `component_id`) | One link per pair |

**`store_status`** — exactly one row, `id = 1`.

| Column | Type | Notes |
|---|---|---|
| `id` | INTEGER PK | Always 1 |
| `is_open` | INTEGER 0/1 | Operator or auto hours (`schedule`, ADR-0015) |
| `closure_reason` | TEXT | Chip value |
| `closure_note` | TEXT | Optional |
| `reopen_estimate` | TEXT | Optional free text |
| `info` | TEXT | Optional banner, max 80 |
| `updated_at` | TEXT | ISO timestamp |
| `updated_by` | TEXT | Actor |

The migration seeds this row with `id = 1`, `is_open = 0`, null closure fields, and `updated_by = 'system'`. Any admin write (status, info, component, or item) also updates this row's `updated_at` and `updated_by` as the global state timestamp, in addition to the changed row. Use a D1 batch so the two writes succeed or fail together.

**`settings`**

| Column | Type | Notes |
|---|---|---|
| `key` | TEXT PK | `pin_hash`, `pin_salt`, `pin_iterations`, `pin_updated_at`, `session_secret`, `stall_address`, `wa_number`, `hero_url`, `qris_url`, `logo_url`, `auto_hours`, `auto_hold_date` |
| `value` | TEXT | Stored value |
| `updated_at` | TEXT | ISO timestamp |

`stall_address` and `wa_number` hold the contact details the operator edits in `/kelola` (ADR-0011). A missing row means “not edited yet”, so deployment config (`STALL_ADDRESS`, `WA_NUMBER` in `wrangler.jsonc`) is used. A stored empty string is an explicit empty value: the public config reports it as unconfigured instead of falling back, so clearing the field actually removes the address or number. `wa_number` is normalized to `62…` digits before storage; `stall_address` is trimmed and collapsed to single spaces, max 160 characters.

`hero_url`, `qris_url`, and `logo_url` hold the current versioned R2 paths (`/media/hero-<version>.<ext>`, and so on) written by the `/kelola` upload slots (ADR-0010). A missing row means no upload yet, so the pages use the static files in `public/assets/`. The values are validated as same-origin `/media/` paths before they enter the public config.

`auto_hours` holds `'1'` or `'0'`; a missing row means on (default on). `auto_hold_date` holds a WIB calendar date (`YYYY-MM-DD`) or an empty string: the day whose 10.00 WIB automatic open is held by an earlier manual close (ADR-0015).

**`login_attempts`**

| Column | Type | Notes |
|---|---|---|
| `ip` | TEXT PK | `CF-Connecting-IP` when `request.cf` is present, otherwise `local`; change-PIN failures use `pin:<ip>` |
| `count` | INTEGER | Failures in the current window |
| `first_attempt_at` | TEXT | Window start |
| `locked_until` | TEXT | Nullable |

All timestamps are UTC ISO 8601 strings. The UI renders them in the device's local time (WIB on the warung's phones). Relative labels (“Diperbarui 5 menit lalu”) are computed from the server timestamp, not from a stored display string.

### 10.2 Phase 2 planned tables (not Phase 1)

- `menu_aliases` — Phase 2b, only if the bot parses free text. Columns: `id`, `target_type` (`item`/`component`), `target_id`, `alias`, `created_at`. Deferred because Phase 2a receives structured order summaries and the user directs the bot.
- `order_drafts` — optional later, only if the bot needs to hold a draft before confirmation. Columns: `id`, `code`, `payload_json`, `status`, `created_at`. Not Phase 1; WhatsApp remains the order record.
- `bot_tokens` — optional if multiple tokens/scopes are needed. Phase 2a can store one hashed token in `settings`.

## 11. API

Base path: `/api/v1`. All responses are JSON with `Cache-Control: no-store`.

### 11.1 Public

**`GET /api/v1/health`**

```json
{ "ok": true, "time": "2026-12-05T10:00:00.000Z" }
```

**`GET /api/v1/menu`**

Returns store status, computed item availability, public config, and meta flags.

```json
{
  "store": {
    "isOpen": true,
    "closureReason": null,
    "closureNote": null,
    "reopenEstimate": null,
    "info": "Besok tutup, buka lagi Jumat.",
    "updatedAt": "2026-12-05T10:00:00.000Z"
  },
  "items": [
    {
      "id": "mie-ayam",
      "name": "Mie Ayam Biasa",
      "description": "Mie lembut, ayam gurih, kuah kaldu panas.",
      "price": 11000,
      "category": "menu",
      "isAddon": false,
      "imageUrl": "/assets/menu/mie-ayam.jpg",
      "available": true,
      "components": [
        { "id": "mie", "name": "Mie", "optional": false, "available": true },
        { "id": "ayam", "name": "Ayam", "optional": false, "available": true },
        { "id": "sayur", "name": "Sayur", "optional": true, "available": false }
      ]
    }
  ],
  "meta": {
    "allSoldOut": false,
    "openForOrders": true,
    "serverTime": "2026-12-05T10:00:00.000Z"
  },
  "config": {
    "stallName": "Mie Ayam Bakso Ceker Pak Bonci",
    "waNumber": "",
    "waConfigured": false,
    "stallAddress": "",
    "stallAddressConfigured": false,
    "mapsUrl": "",
    "mapsConfigured": false,
    "heroUrl": null,
    "qrisUrl": null,
    "logoUrl": null
  }
}
```

Notes:

- `available` is computed server-side from item and component stock only.
- Only active items are returned, in `sort_order`; components are returned in `sort_order`.
- Inactive components are omitted from `components`; a required inactive component makes the item unavailable.
- `openForOrders` is `store.isOpen && at least one item available`. The frontend disables add buttons and checkout when it is false, even if individual items are still in stock.
- The frontend must not reimplement availability logic; it renders the server result.
- Unconfigured values are returned as empty strings, never as the raw placeholder token, so clients only check the `*Configured` flags and never render `[WA_NUMBER]` by accident. A configured deployment returns e.g. `"waNumber": "62812…"` (normalized) and `"waConfigured": true`.
- `waConfigured` is true only when the value normalizes to `62` + 8–13 digits. `stallAddressConfigured` and `mapsConfigured` are true only when their values are non-empty and not placeholders; `mapsConfigured` also requires an `https://` URL.
- `waNumber` and `stallAddress` come from the D1 `settings` rows the operator edits in `/kelola` when present, otherwise from deployment config (ADR-0011). `mapsUrl` and `stallName` stay deployment config.
- `heroUrl`, `qrisUrl`, and `logoUrl` are `null` until the operator uploads an image, or a same-origin `/media/...` path when one exists. The customer page uses `heroUrl` for the hero photo, the payment page uses `qrisUrl`, and `/favicon` redirects to `logoUrl`. Pages fall back to `public/assets/hero.jpg`, `public/assets/qris.png`, and `public/assets/favicon.svg`.
- Incoming numbers are accepted as `08…`, `62…`, `+62 …`, or `8…` and normalized to `62…` before storage and before `wa.me` links are built.

### 11.2 Admin

All admin endpoints except `session`, `setup`, `login`, and `logout` require a valid session cookie.

| Method | Path | Body | Result |
|---|---|---|---|
| GET | `/admin/session` | — | `{ configured, authenticated, pinUpdatedAt }` |
| POST | `/admin/setup` | `{ pin }` | Sets PIN + session cookie; 409 if already configured |
| POST | `/admin/login` | `{ pin }` | Session cookie; 401 bad PIN; 429 locked |
| POST | `/admin/logout` | — | Clears cookie and revokes all sessions |
| GET | `/admin/state` | — | Full admin state + config |
| POST | `/admin/store/open` | — | Resets stock, opens store, clears any auto-hours hold, returns state |
| POST | `/admin/store/close` | `{ reason, note, reopenEstimate }` | Closes store; sets a hold if before 10.00 WIB; returns state |
| PATCH | `/admin/store/schedule` | `{ auto: boolean }` | Turns auto hours on/off (clears any hold when turning on), returns state; 400 `invalid_auto` when `auto` is not boolean |
| PATCH | `/admin/store/info` | `{ info }` | Updates banner, returns state |
| PATCH | `/admin/store/contact` | `{ stallAddress, waNumber }` | Saves D1 contact details, returns state; 400 on address > 160 chars or an invalid number |
| PATCH | `/admin/components/:id` | `{ available: boolean }` | Toggles component, returns state |
| PATCH | `/admin/items/:id` | `{ available: boolean }` | Toggles item, returns state |
| GET | `/admin/editor` | — | Full editor state: all items (incl. hidden) with content + links, all components |
| POST | `/admin/editor/items` | `{ id, name, description, price, category, isAddon?, imageUrl? }` | Creates item; 409 if id exists |
| PATCH | `/admin/editor/items/:id` | `{ name, description, price, category, imageUrl }` | Updates item content |
| DELETE | `/admin/editor/items/:id` | — | Hard-deletes item + links (+ R2 object) |
| PATCH | `/admin/editor/items/:id/active` | `{ active: boolean }` | Shows/hides item (`is_active`) |
| PUT | `/admin/editor/items/:id/links` | `{ links: [{ id, optional }] }` | Replaces component links; only `sayur` may be optional |
| POST | `/admin/editor/components` | `{ id, name, sortOrder? }` | Creates component |
| POST | `/admin/editor/items/:id/image` | raw image bytes (≤ 2 MB) | Validates JPEG/PNG/WebP by magic bytes, stores in R2, sets `image_url` |
| POST | `/admin/editor/hero` \| `/admin/editor/qris` \| `/admin/editor/logo` | raw image bytes (≤ 2 MB) | Validates and stores `hero-<version>.*` / `qris-<version>.*` / `logo-<version>.*` in R2, then saves the path in `settings` |
| POST | `/admin/pin` | `{ currentPin, newPin }` | Rotates PIN + session secret, returns new cookie; 429 after 5 wrong current PINs in 15 minutes |

All non-GET admin requests must send an `Origin` header matching the deployment origin. Missing or mismatched origins return `403 forbidden_origin`.

Admin state shape:

```json
{
  "store": { "isOpen": false, "closureReason": "Bahan habis", "closureNote": "Ceker habis", "reopenEstimate": "Besok pagi", "info": null, "updatedAt": "...", "updatedBy": "admin" },
  "components": [
    { "id": "ceker", "name": "Ceker", "isAvailable": false, "updatedAt": "...", "updatedBy": "admin" }
  ],
  "items": [
    {
      "id": "mie-ayam-ceker",
      "name": "Mie Ayam Ceker",
      "price": 11000,
      "category": "menu",
      "isAddon": false,
      "imageUrl": "/assets/menu/mie-ayam-ceker.jpg",
      "isAvailable": true,
      "available": false,
      "components": [
        { "id": "ceker", "name": "Ceker", "optional": false, "available": false }
      ],
      "updatedAt": "...",
      "updatedBy": "admin"
    }
  ],
  "meta": { "allSoldOut": false, "openForOrders": false },
  "config": { "...": "same as public config" },
  "contact": { "stallAddress": "Jl. …", "waNumber": "62812…" },
  "schedule": { "auto": true, "holdDate": null }
}
```

The admin state returns active components and items in `sort_order`. `isAvailable` is the raw row value; `available` is the computed sellability. `config` matches the public config. `contact` repeats the raw stored values (`null` when the operator has never saved contact details) so `/kelola` can prefill the form without guessing. `schedule.auto` is false only when `auto_hours` is `'0'`; `schedule.holdDate` is the WIB date whose 10.00 open a manual close is holding, or `null` (ADR-0015).

### 11.3 Error format

```json
{ "error": { "code": "invalid_pin", "message": "PIN harus 6 digit." } }
```

Status codes: 200, 400, 401, 403, 404, 409, 413, 415, 429, 500.

Admin validation errors return 400 with codes such as `invalid_reason`, `invalid_note`, `invalid_estimate`, `invalid_info`, and `invalid_auto`.

### 11.4 Phase 2 planned API (not Phase 1)

- `POST /api/v1/bot/status` — Bearer token, scoped `status:write`. Body: `{ isOpen, closureReason, closureNote, reopenEstimate, info }`.
- `PATCH /api/v1/bot/components/:id` — Bearer token, scoped `stock:write`. Body: `{ available }`.
- `PATCH /api/v1/bot/items/:id` — Bearer token, scoped `stock:write`. Body: `{ available }`.
- `POST /api/v1/bot/inbound` — normalized command: `{ action, target, value, source, rawText }`. Returns the applied result and a human-readable summary.
- All bot writes set `updated_by = 'bot'` and `updated_at`.
- The bot never connects directly to D1. It goes through the API so validation and audit stay in one place.
- Phase 2a does not parse free text; the user translates the mother's voice note into a command. Aliases are Phase 2b.

## 12. WhatsApp templates

Style: warm, structured, no emoji, everyday Indonesian. No em dashes; use `=` between item and price. The customer sends these; the warung replies manually.

“Halo, Bu” is used because the warung is run by the mother. The son may receive orders first during the transition and forward them; the greeting stays correct for the customer's relationship with the warung.

### 12.1 Pickup order, paid by QRIS

The customer sends this message first, then attaches the payment screenshot in the same chat. Every line is also what the ticket and the confirmation preview show.

```text
Halo, Bu. Saya mau pesan di Mie Ayam Bakso Ceker Pak Bonci.

Kode: #A7K2
Nama: Budi
Ambil: di warung

Pesanan:
1. Mie Ayam Bakso Ceker x1 = Rp12.000
   Sayur: pakai
   Tambahan: Bakso x1 = Rp3.000
   Catatan: kuah agak banyak
2. Es Teh x2 = Rp6.000

Perkiraan total: Rp21.000

Sudah saya bayar lewat QRIS. Bukti bayarnya saya kirim di chat ini.
Tolong cek stok dan total akhirnya. Terima kasih.
```

### 12.2 Payment screenshot follow-up

Sent right after 12.1, as a separate image message in the same chat. The app has no template for this because the app does not touch the file.

```text
Bukti bayar untuk pesanan #A7K2.
```

### 12.3 General inquiry when closed

```text
Halo, Bu. Saya lihat warung sedang tutup. Boleh tanya kira-kira buka lagi kapan? Terima kasih.
```

### 12.4 Asking for the QRIS when none is on the site

```text
Halo, Bu. Saya mau pesan #A7K2. QRIS-nya belum ada di halaman, boleh dikirim di chat ini? Terima kasih.
```

### 12.5 Warung reply templates (manual)

```text
Halo, pesanan #A7K2 sudah kami terima. Total akhir Rp21.000. Kalau belum bayar, kirim bukti QRIS-nya ya. Ambil di warung, sebut nama Budi.
```

```text
Halo, maaf. Untuk pesanan #A7K2, Mie Ayam Ceker habis. Mau ganti ke Mie Ayam Bakso atau Mie Ayam Biasa? Totalnya saya sesuaikan.
```

## 13. Validation and edge cases

| Case | Behavior |
|---|---|
| Store closed | Menu visible; add buttons disabled; checkout blocked; show closure reason/estimate; WA inquiry link. |
| All items sold out | Banner; checkout blocked; store stays open; operator can close manually. |
| Item sells out during checkout | Re-fetch catches it; list affected lines; require “Hapus yang habis” before sending. |
| Sayur sells out during checkout | Force “tanpa sayur”; show notice; do not block. |
| Add-on bakso sells out | Zero the add-on; list it; require confirmation before sending. |
| Price changed while cart open | Re-fetch; recompute; show new total; if the change is unexpected, the customer can cancel. |
| Item removed from menu | Treated as unavailable; remove from cart after confirmation. |
| Quantity > 10 per line or per item | Clamp or block; toast explains the limit. |
| Total units > 20 | Block the add; toast explains the limit. |
| Name empty or < 2 chars | Inline error; do not send. |
| Name > 20 chars | Inline error; do not send. |
| Name contains digits | Inline error; prevents phone numbers in the name field. |
| Menu re-fetch fails at checkout | Block checkout; show “Coba lagi”; keep the cart. |
| Note > 100 chars (per bowl) | Input maxlength; server-side validation if ever posted. |
| Order note > 120 chars | Input maxlength. |
| `wa.me` fails | Message remains visible; “Salin pesan” works; “Buka WhatsApp” can be retried. |
| Clipboard unavailable | Select the message text and show “Salin manual”; the message stays visible. |
| WA number not configured | “Buka WhatsApp” disabled; copy works; operator sees a setup warning in `/kelola`. |
| Stall address/maps not configured | The checkout pickup card shows only the label and the ticket hides the pickup card; operator sees a setup warning. |
| Operator saved contacts wrong | Fix it in `/kelola` → **Kontak warung**; no deploy, no menu sync; the change is live on the next fetch. |
| Duplicate orders | 4-char code helps the warung distinguish; no deduplication server-side. |
| Status stale | Refreshed every 60 seconds while visible; timestamp shown; checkout always re-fetches. |
| Auto hours on (default) | Cron opens at 10.00 WIB (resets stock) and closes at 17.00 WIB Monday–Saturday with reason “Sudah lewat jam buka” and estimate “Besok, 10.00” (“Senin, 10.00” after a Saturday close); actor `schedule` shown as “jadwal”. On Sunday both crons return `skipped` with reason `sunday` and write nothing, so the warung stays closed unless the operator opens it manually. |
| Manual close before 10.00 WIB | Holds that day's 10.00 automatic open (`auto_hold_date`); the hold is cleared on the next non-Sunday cron run, a manual open, or turning auto back on. A Sunday hold date is cleared as stale on Monday. |
| Auto hours off | Both cron triggers are no-ops; the operator opens and closes manually. |
| Scheduled close at 17.00 WIB | Store closes with stock preserved; customer page shows “Tutup · Sudah lewat jam buka” and “Buka lagi: Besok, 10.00” (“Buka lagi: Senin, 10.00” after a Saturday close). |
| PIN lost | Recovery procedure in `docs/OPERATIONS.md`; requires D1 access. |
| Phone lost | Change PIN from another device; all old sessions invalidated. |
| Bot misparses (Phase 2) | Phase 2a has no autonomous parsing; the user issues commands. |

## 14. Non-functional requirements

- **Performance:** first meaningful menu render under 2 s on a mid-range phone and 4G; static assets cached; API response under 300 ms typical.
- **Browser support:** current Chrome, Safari, Firefox, and Edge on mobile and desktop; ES2020; no Internet Explorer. Clipboard falls back to manual selection when the API is unavailable.
- **Size:** no framework bundle; CSS + JS small enough to load quickly on mobile data.
- **Accessibility:** WCAG 2.1 AA contrast; labels on inputs; focus visible; keyboard operable; `aria-live` for cart/status updates; 44 px customer targets; 56 px admin targets; reduced-motion support.
- **Security:** prepared SQL; HttpOnly cookie; SameSite=Lax; Secure on HTTPS; HSTS on HTTPS; required same-origin `Origin` on state-changing admin requests; atomic PIN rate limit with a separate change-PIN bucket; logout revokes sessions; constant-time hash comparison; no secrets in client; no PII logs; CSP restricted to self; `X-Content-Type-Options: nosniff`; `Referrer-Policy: same-origin`; `frame-ancestors 'none'`; dynamic text rendered with `textContent`, not `innerHTML`.
- **Privacy:** nickname + order only; no phone/address/bank; no analytics that collect PII.
- **Reliability:** D1 is the single runtime store; no queue; graceful error states; WhatsApp copy fallback.
- **Cost:** Cloudflare Workers free tier + D1 free tier (500 MB, 7-day Time Travel) + R2 free tier (10 GB-month storage, class A/B operations). No paid services in Phase 1.
- **Maintainability:** one Worker, source modules (`index`, `api`, `auth`, `db`, `config`, `http`, `media`, `seo`), plain HTML/CSS/JS, migrations, one menu sync script.

## 15. Acceptance criteria (Phase 1)

1. A customer on a 360 px viewport can see store status, info banner, menu sections, prices, and sold-out badges.
2. The frontend renders menu and status only from `/api/v1/menu`; no menu names, prices, or status are hardcoded.
3. A customer can add a mie, toggle sayur, add bakso, add a note, and see the line total update.
4. A customer can add standalone ceker/pangsit/kerupuk and drinks.
5. Quantity limits: 10 per item, 20 total units; attempts beyond the limit are blocked with a clear message.
6. Checkout requires a 2–20 char nickname; pickup is the only order type; no phone/address/table fields exist.
7. Checkout re-fetches the menu; closed store, all-sold-out, and sold-out lines are handled without sending an invalid order.
8. The WhatsApp message matches the templates and includes code, nickname, pickup, items, options, notes, estimate, and payment note.
9. The confirmation screen shows the message, a working `wa.me` link when configured, and a copy button.
10. The ticket page shows a large code, name, items, options, notes, estimate, and the warung address with a copy button and Maps link when configured.
11. The operator can create a PIN, log in, remain logged in for 7 days, log out, and change the PIN.
12. PIN attempts are limited to 5 per 15 minutes per IP.
13. The operator can open/close the warung with reason, note, and reopen estimate.
14. Opening resets all stock; closing preserves stock.
15. The operator can set/clear an 80-char info banner.
16. The operator can toggle each component and see which items are affected; dependent items update without individual toggles.
17. The operator can toggle kerupuk and drinks, which have no component dependency.
18. When all items are unavailable, the customer sees a banner and checkout is blocked; the store is not auto-closed.
19. No customer phone number, address, bank account, or full name is requested or stored.
20. `npm run check` passes and the mobile flow is manually verified.
21. The operator can edit name, description, price, and category in `/kelola` and see the change on the customer page without a redeploy.
22. The operator can replace an item photo, the hero photo, the QRIS image, and the logo from `/kelola`; each upload opens a crop editor (rotate, zoom, pan) and is compressed on the device to fit the 2 MB / 2000 px server cap, then validated server-side (type by magic bytes) and served from versioned `/media/*` paths. The logo is used as the header mark and the tab icon.
23. Hiding an item removes it from the public menu; deleting it removes the row, its links, and its R2 object so a later sync cannot resurrect it.
24. A menu sync preserves operator-edited content and availability while still refreshing structure (links, add-on flag, sort order).
25. The operator can change the pickup address and WhatsApp number in `/kelola` → **Kontak warung**; the customer footer, ticket, and all `wa.me` links use the new values without a redeploy, and invalid numbers are rejected before saving.
26. When closed, the customer page shows the human reason (the note when the reason is `Lainnya`), the reopen estimate when set, and the last update time; the raw `Lainnya` label is never shown by itself.
27. The payment step shows the QRIS uploaded in `/kelola` with the estimated total and a save-image action; when no QRIS exists it says so and still lets the order continue.
28. The payment step holds the next action for 5 seconds, then opens the warung's WhatsApp chat with the message pre-filled; the app never reads, encodes, uploads, or stores the payment screenshot, and the confirmation step names the attach step.
29. Auto hours are on by default: the Worker opens at 10.00 WIB (resetting stock) and closes at 17.00 WIB (preserving stock) Monday–Saturday with `updated_by = 'schedule'` shown as “jadwal”; a Saturday close sets estimate “Senin, 10.00” and other closes “Besok, 10.00”; on Sunday both crons skip with `reason: 'sunday'` and write nothing (no open, no close, no hold), so Sunday stays closed unless opened manually; a manual close before 10.00 WIB skips that day's automatic open; manual open and close always win; `/kelola` shows “Jam otomatis 10.00–17.00” with the toggle, four note states (off, hold, Sunday closed, default), and toasts, and turning it off makes both crons no-ops.
30. `/` is indexable with canonical `https://mieayampbonci.ravlyr.my.id/`, Open Graph and Twitter tags, and a valid `Restaurant` JSON-LD block that follows `/kelola` contact settings, hero photo, and maps URL plus the fixed geo, Instagram, and 10.00–17.00 Monday–Saturday hours (no Sunday); `robots.txt` and `sitemap.xml` are served; `*.workers.dev` and `/index.html` return 301 to the canonical homepage; no CSP violation is reported for the JSON-LD block.

## 16. Phase plan

### Phase 1 — this build

- Customer menu, cart, checkout, WA message, ticket, `/bayar`.
- `/kelola`: PIN, status, info, component stock, item stock for items without components.
- Auto hours via Cloudflare cron and the A4 QR poster (`/poster.html`), ADR-0015.
- `menu.json` + sync script.
- D1 schema, migrations, deployment docs.

### Phase 2a — internal relay

- Customer orders still go to the son's WhatsApp number.
- Son listens to the mother's voice notes and issues commands to Hermes.
- Hermes (local) relays structured order summaries to the mother and applies status/stock updates through a scoped API token.
- No autonomous voice parsing.
- No aliases.
- No customer-facing bot.
- WhatsApp gateway/provider still undecided; official provider preferred over a personal-number bridge.

### Phase 2b — autonomous assistant

- Add `menu_aliases` and free-text parsing for informal Indonesian/Javanese updates.
- Optional `order_drafts` if the bot needs a draft lifecycle.
- Customer-facing inquiries (“ceker ada?”) if a public number is added.
- Official WhatsApp Cloud API or a stable provider.
- Evaluate whether the bot can parse voice notes directly.

## 17. Open items

- Real `[WA_NUMBER]` for orders. Can now be set from `/kelola` → **Kontak warung** and stored in D1 instead of deployment config.
- Real `[STALL_ADDRESS]`. (`[MAPS_URL]` is already configured in `wrangler.jsonc` vars; examples here stay placeholdered.) The address can also be set from `/kelola`.
- Static QRIS image (replace the placeholder; can now be uploaded from `/kelola` to R2 instead of committing a file).
- Hero photo: currently a placeholder photo of Pak Bonci's blue gerobak from its FoodMo listing (Singosari, Semarang). Replace with the owner's own photo; fallback is the illustrated bowl.
- Menu item photos: internet placeholders (real Pak Bonci listing photos, Wikimedia Commons CC BY-SA, and other web photos; see `docs/OPERATIONS.md` §2.13). Replace all of them with the warung's own photos before production launch.
- Choose the Phase 2 WhatsApp gateway/provider.
- Decide whether Hermes stays local or moves to a small VPS.
- Decide whether “tambah mie” or “telur” will be added later (not now).
