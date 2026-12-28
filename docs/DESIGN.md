# DESIGN — Mie Ayam Bakso Ceker Pak Bonci

Status: Phase 1 implemented. Final direction: kunyit-yellow warung field, warm paper, ink poster. Verified at 360 px.
Last updated: 2026-12-18.

## 1. Design intent

**Kunyit yellow, poster page.** Warm cream paper, off-white cards with ink outlines, one saturated kunyit-yellow field, chili red only for accents, links, and warnings, warm black ink. The page should feel like a warung sign painted on board: flat colour, heavy outlines, one hard shadow, and no decoration that does not do a job. Yellow is the field, not the whole page; most of the screen stays cream.

Three adjectives: **bersih, berani, jujur** — clean, bold, honest.

- Clean: warm light surfaces, off-white cards with a single ink outline, one yellow field. No texture, no glass, no gradients.
- Bold: large sentence-case display type and one saturated kunyit hero. Red is a thin accent line, not a second theme.
- Honest: status and stock are always visible. Photos are real. No fake urgency, no hidden fees, no decoration that implies something the warung does not do.

The customer page is a menu, not a landing page. Food and status come first.

## 2. Principles

1. **Status first.** A customer should know whether the warung is open before reading the menu.
2. **One thumb.** Primary actions sit within reach at the bottom of the screen.
3. **Big targets.** Customer controls are at least 44 px; `/kelola` controls are at least 56 px.
4. **Honest states.** Closed, sold out, loading, and error states are designed, not afterthoughts.
5. **No surprises.** Prices, estimated total, and payment steps are visible before WhatsApp.
6. **Calm under rush.** `/kelola` uses plain labels, immediate feedback, and an undo action.
7. **Local voice.** Indonesian, casual, short. No corporate phrasing.
8. **Poster, not template.** Hard ink outlines, one hard offset shadow per card, and a single tilted chili sticker on the hero photo. Those three are the signature. No halftone dots, diagonal stripes, gradients, glass, or extra stickers; the yellow is the warung sign, flat and print-like.

## 3. Visual language

### 3.1 Color tokens

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#FFF8E8` | Page background, browser theme |
| `--paper-2` | `#F7EBD2` | Alternating surface, disabled fill |
| `--card` | `#FFFDF7` | Cards, inputs, drawer |
| `--ink` | `#171310` | Text, icons, primary buttons |
| `--ink-soft` | `#4A4038` | Secondary text |
| `--muted` | `#6E5E50` | Helper text, timestamps |
| `--line` | `#E4D5BC` | Dividers, 1 px borders |
| `--brand` | `#F2B705` | Hero field, brand letters, cart total |
| `--brand-deep` | `#D99A00` | Yellow borders and accents |
| `--brand-soft` | `#FCEFCF` | Info banner, selected states |
| `--focus` | `#171310` | Focus ring |
| `--chili` | `#C62828` | Links, hero top rule, sold out, errors |
| `--chili-dark` | `#9E1F1F` | Danger button background, error text |
| `--green` | `#1B6A40` | Open status, available switch |
| `--green-strong` | `#0F4A2D` | Open status text on yellow |
| `--green-soft` | `#E8F3E4` | Open status background |
| `--red-soft` | `#FBEAE4` | Closed and sold-out background |
| `--white` | `#FFFFFF` | Text on chili and danger fills |

Kunyit is the colour of the spice, the fried shallots, and the painted warung sign. It is a field colour, never a text colour: no type, thin icon, or 1 px rule in `--brand`. The gerobak blue in `public/assets/hero.jpg` (around `#396077` to `#508090`) is the only blue left on the page, and it becomes the focal point because nothing in the UI competes with it.

Rules:

- Primary button: `--ink` background, `--paper` text, 1 px ink border. Contrast 17.45:1.
- Primary hover: `--ink-soft`. No gradient.
- Secondary button: `--card` background, 1 px `--line` border, ink text. Hover: ink border, `--brand-soft` fill.
- Danger: `--chili-dark` background, white text, 7.87:1.
- Never use yellow for text, icons, or borders that carry meaning. Ink on `--brand` is 10.16:1; use it only for fills.
- Never use color alone for status. Pair it with a label and a dot or icon.
- No gradients on buttons, cards, or surfaces.
- Focus ring: 3 px ink, 3 px offset. On the footer, cart bar, and toast, use `--brand` so the ring stays visible.
- Large surfaces stay light. Ink is only the footer, cart bar, toast, and primary buttons.

### 3.2 Typography

| Role | Family | Weight | Notes |
|---|---|---|---|
| Display | Archivo Black | 400 | Sentence case, line-height 1.02, tracking -0.02em |
| Body | Plus Jakarta Sans | 400 | 16 px base, 1.55 line-height |
| Label / button | Plus Jakarta Sans | 700 | 13–16 px |
| Heading | Plus Jakarta Sans | 700–800 | 24–32 px |
| Eyebrow | Plus Jakarta Sans | 700 | 11 px, uppercase, letter-spacing 0.13em |

Scale:

| Size | Use |
|---|---|
| 11 px | Eyebrow |
| 12 px | Status pill, caption, counter |
| 13–14 px | Helper, meta, menu description, price |
| 16 px | Body, inputs |
| 17–19 px | Menu card name |
| 24–32 px | Section heading |
| 29–34 px | Hero mobile, six-word warung name |
| 39–44 px | Hero desktop, sized off the copy column |
| 44–64 px | Ticket code |

Hero headline max-width: 19ch. The name “Pak Bonci” is wrapped in `.no-break` so it never splits across lines. Below 340 px the hero headline drops to 29 px to keep three lines. From 1000 px the hero copy is a container and the headline is `min(44px, 9.15cqi)`, so “Mie Ayam Bakso dan” always fits on the first line whatever the column width. Never use display type below 24 px. Never use body text below 13 px.

### 3.3 Spacing, radius, borders, shadows

Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 80, 96.

Radius:

- 8 px: buttons, badges, inputs, thumbnails.
- 10 px: small thumbs, alert boxes.
- 12 px: cards, hero frame, payment cards.
- 16 px: drawer top, dialogs, ticket.
- 999 px: status pill, chips, QR code frame.

Borders:

- 1 px solid `--line` for inputs, dividers, steppers, and cards inside the cart drawer.
- 2 px solid `--ink` for cards on the customer page: menu cards, how-to card.
- 5 px solid `--ink` around the hero photo on mobile, 6 px from 900 px.
- 3 px solid `--chili` as the hero top rule, 3 px solid `--ink` as the hero bottom rule, echoing a painted sign board.
- 1 px dashed `--line` for ticket perforation and the pickup card.

Shadows:

- Card: `4px 4px 0 var(--ink)` — one hard offset, no blur.
- Hero photo: `8px 8px 0 var(--ink)` on mobile, `12px 12px 0` from 900 px.
- Sticker: `4px 4px 0 var(--ink)`.
- Floating card: `0 18px 48px rgba(23, 19, 16, 0.18)` for dialogs, drawer, ticket.
- Drawer and toast: `0 12px 30px rgba(23, 19, 16, 0.28)`.
- Hover never adds a second shadow and never lifts the card.

### 3.4 Texture and decoration

- Hero: flat `--brand`, 3 px chili top rule, 3 px ink bottom rule. Ink headline, `--ink-soft` subcopy, ink eyebrow with an ink 28 px rule. Primary button is ink with cream text; secondary is transparent with a 55% ink border. No pattern, no stripes, no gradient.
- Hero photo: 4/3, 5–6 px ink frame, 16 px radius, ink offset shadow, documentary caption below in `--ink-soft`. One chili sticker, “Sejak 1980”, sits on the bottom-right corner, rotated -3°. Exactly one sticker on the page.
- Sold out is carried once, by the disabled “Habis” button. No second “Habis” badge on the same card.
- Menu photos: real dish photos, portrait crops, 8 px radius. Missing photos fall back to the bowl illustration.
- No paper grain, no halftone, no emoji decoration, no stock lifestyle imagery.

### 3.5 Motion

- Standard: 150–160 ms ease-out for color and border changes.
- Drawer: 140 ms fade on mobile, 220 ms slide on desktop.
- Modal: 220 ms.
- Toast: 180 ms.
- No hover lift, no press translate, no parallax, no infinite animation.
- `prefers-reduced-motion: reduce` removes transforms and shortens transitions to 0.01 ms.

## 4. Layout

### 4.1 Grid

- Max content width: 1120 px.
- Gutters: 20 px mobile, 32 px tablet, 48 px desktop.
- Mobile-first; breakpoints at 640 px, 900 px, 1200 px.
- CSS Grid for menu sections; flex for rows and controls.
- Safe-area insets for the sticky cart bar and drawer: `env(safe-area-inset-bottom)`.

### 4.2 Customer page structure

1. Info banner (conditional).
2. Sticky header: brand + status pill only. Customer pages contain no link to `/kelola`.
3. Hero: eyebrow, headline, subcopy, CTAs, status line, photo.
4. Closure panel (conditional).
5. Menu section: heading, note, three groups.
6. “Cara pesan” section.
7. Footer.
8. Sticky cart bar (when the cart has items).
9. Cart drawer: order, checkout, confirmation.
10. Toast and dialogs.

### 4.3 Desktop behavior

- Hero becomes a two-column split: copy left, photo right, 48 px gap.
- Menu mie cards become a 2×2 grid. Tambahan and Minuman use two columns from 640 px and four columns from 900 px.
- Tambahan and Minuman cards switch to a top photo at 900 px.
- Cart drawer becomes a right-side panel, 420 px wide, with a 1 px left border.
- Header and hero share the same max width.
- The page should still look intentional at 1280 px, not stretched.

### 4.4 Mobile behavior

- Single column for mie cards.
- Photo cards: 96 px portrait thumbnail on the left, text on the right, price and action on one row at the bottom. 124 px from 640 px, 136 px for mie cards from 900 px.
- Cart bar sticky at the bottom with safe-area padding.
- Cart drawer is a bottom sheet, 92dvh, 16 px top radius, drag handle.
- Checkout is a two-step flow inside the sheet: “Pesananmu”, then “Lengkapi pesanan”.
- Sticky header height: 56 px. The status pill stays visible on scroll.
- Anchor jumps use `scroll-margin-top: calc(var(--header-h) + 16px)`.

## 5. Components

### 5.1 Buttons

| Variant | Background | Text | Border | Use |
|---|---|---|---|---|
| Primary | `--ink` | `--paper` | 1 px ink | Add, send, open, confirm |
| Secondary | `--card` | `--ink` | 1 px line | Copy, back, secondary actions |
| Ghost | transparent | `--ink` | none | Cancel, quiet actions |
| Danger | `--chili-dark` | white | 1 px chili-dark | Close warung, remove |
| Link | transparent | `--chili` underline | none | “Lihat tiket”, “Tanya warung” |

Sizes: sm 44 px, md 48 px, lg 56 px. Customer actions use md or lg. Admin actions are forced to 56 px by `.admin-body` even when marked sm or md. Full-width on mobile for primary checkout actions.

Disabled: `--paper-2` background, `--line` border, muted text, no shadow, not-allowed cursor, `aria-disabled="true"`. On the yellow hero, primary stays ink with cream text, secondary goes transparent with an ink border. The disabled secondary link uses a 6% ink fill, 30% ink border, and `#6B5B4A` text.

### 5.2 Status pill

- Pill, 1 px `--line` border, 6 px 10 px padding, 12 px bold text.
- Open: `--green-soft` background, green text and dot.
- Closed: `--red-soft` background, `--chili-dark` text and dot.
- Unknown/loading: `--paper-2` background, muted text and dot.
- Never rely on color alone; the word “Buka”/“Tutup” is always present.
- Optional line under the pill: “Diperbarui 5 menit lalu”.

### 5.3 Info banner

- Full-width `--brand-soft` band at the top.
- 1 px `--line` bottom border.
- 20 px ink circle with a yellow “!”, plus 13 px semibold text.
- Max 80 chars; wraps to two lines on mobile.
- Not dismissible.

### 5.4 Menu card

- Off-white card, 2 px `--ink` border, 12 px radius, `4px 4px 0 var(--ink)` shadow.
- Padding 16 px; 12 px on photo cards from 640 px.
- Photo: 96 px wide on mobile, 1 px line border, 8 px radius, stretched to card height. Missing photo falls back to the bowl illustration.
- Name: 17–19 px, 800 weight.
- Description: 13 px, muted, clamped to two lines on photo cards.
- Badge: 10 px uppercase, 1 px border, 999 px radius. Only add-ons carry one: “Tambahan”, yellow fill with ink text.
- Price: plain text, 13–14 px, 700 weight. No price pill.
- Add button: 48 px primary, “Tambah”. Closed store: disabled, text “Tutup”. Sold out: disabled, text “Habis”.
- Add-on card: badge “Tambahan”, disabled button “Pilih di keranjang”.
- Sold out: card background `--paper`, name and price muted, photo grayscale, disabled “Habis” button. No badge, no rotated stamp.
- Hover (desktop): border stays ink, shadow stays put. No lift, no colour change.
- Focus: visible ring on the add button only.

### 5.5 Quantity stepper

- 44×44 px buttons, 1 px `--line` border, `--card` background, 8 px radius.
- Number centered, 16 px bold, min-width 30 px.
- Minus disabled at 1; plus disabled at 10 or when the total unit cap is reached.
- Accessible labels: “Kurangi porsi”, “Tambah porsi”.

### 5.6 Switch (admin)

- Whole row is a button with `role="switch"` and `aria-checked`.
- Track: 56×32 px, 1 px `--line` border, 999 px radius.
- Thumb: 26 px white circle, soft shadow.
- On: green track, thumb right. Off: `--paper-2` track, thumb left.
- Label: “Tersedia” / “Habis” next to the switch.
- Row height: at least 64 px.
- Disabled during request; show a small spinner in the thumb.
- Impact text below the row: 13 px muted.

### 5.7 Chips

- Height 56 px in `/kelola`; 1 px `--line` border, 999 px radius, 14 px bold.
- Unselected: `--card` background, ink text.
- Selected: ink background, cream text.
- Used for closure reasons. Radio semantics with native inputs inside labels.

### 5.8 Inputs and textareas

- Height 52 px customer, 56 px admin; 1 px `--line` border, 8 px radius, `--card` background.
- Font-size 16 px (prevents iOS zoom).
- Label above, 14 px bold; helper below, 13 px muted; error below, 13 px chili.
- Focus: 2 px ink outline, 1 px offset. Focus is never red; red belongs to errors.
- Error: chili border + `aria-invalid="true"` + error text linked by `aria-describedby`.
- Character counter on the right for limited fields.
- No placeholder-only labels.

### 5.9 Cart line

- Card block, 1 px `--line` border, 10 px radius.
- Top row: item name + line total; quantity stepper on the right.
- For mie lines, quantity applies the same sayur, add-on, and note to every bowl in the line. The add-on stepper is per bowl; the line total multiplies by quantity.
- Options: sayur checkbox styled as a chip, bakso stepper, note input.
- Remove: 44 px ghost button.
- Divider between lines.
- Empty state: bowl illustration, “Keranjang masih kosong”, “Pilih menu di atas untuk mulai.”

### 5.10 Drawer / bottom sheet

- Mobile: fixed bottom, 100% width, 92dvh, 16 px top radius, 1 px line border, drag handle.
- Desktop: fixed right, 420 px, full height, 1 px left border, no radius.
- Backdrop: `rgba(23, 19, 16, 0.5)`.
- Focus moves to the sheet; Escape closes; body scroll locked.
- Header: title + 44 px close button.
- Body scrolls; footer action stays reachable above the keyboard.
- Step titles: “Pesananmu”, “Lengkapi pesanan”, “Kirim pesanan”.

### 5.11 Toast

- Ink background, cream text, 10 px radius, soft shadow.
- Position: bottom center, above the cart bar and safe area.
- Auto-dismiss after 6 s; pause on hover/focus.
- `role="status"`, `aria-live="polite"`.
- Action example: “Ceker habis. 3 menu ikut habis. Urungkan.”

### 5.12 Dialog

- Mobile: bottom sheet; desktop: centered card, max-width 480 px.
- Card, 1 px line border, 16 px radius, `--shadow-float`.
- Title 22 px, body 15 px, actions stacked on mobile and inline on desktop.
- Destructive actions use danger styling and a clear consequence sentence.

### 5.13 Ticket

- Max-width 520 px, centered, card, 2 px ink border, 16 px radius, `4px 4px 0 var(--ink)` shadow.
- No perforation notches: the card is a poster panel, not a till receipt.
- Code: 44–64 px display type, letter-spacing 0.06em.
- 1 px dashed divider between header and items.
- Items: qty × name, options on a second line, notes in italic/muted.
- Total: large, right-aligned, with “Perkiraan total”.
- Footer: “Tunjukkan halaman ini ke warung.”
- Print styles: white background, black text, no shadow, hide actions.

### 5.14 Photo editor

One dialog handles every upload: logo, hero photo, QRIS, and item photos.

- Stage: the crop frame itself, 1 px `--line` border, 12 px radius, `--paper-2` backing. The frame hugs the photo, so a portrait crop does not float inside a wide empty box.
- Frame per slot: logo 1:1 (1024 px), hero 4:3 (1600×1200), item photo 720×935, QRIS follows the uploaded image (longest side ≤ 1000 px) so nothing is cropped.
- Controls: rotate left, rotate right, “Tengah” reset, and a 1×–3× zoom slider. Drag to pan, pinch on touch, wheel on desktop.
- Output line under the controls: `1600 × 1200 px · 121 KB`, muted, tabular numbers. It refreshes after every move.
- Actions inline: “Pakai foto” primary, “Batal” ghost. Both 56 px and equal width.
- The device re-encodes to WebP (PNG for QRIS) at the highest quality that fits under 1.95 MB, with a 2000 px ceiling. A portrait crop shrinks sideways so the whole card stays inside 92dvh.
- Nothing uploads until “Pakai foto”. Closing the dialog throws the edit away and keeps the old image.
- Never rely on the browser alone: the server repeats magic-byte, size, and dimension checks.

## 6. Page specs

### 6.1 Customer menu `/`

**Info banner (conditional)**

`--brand-soft` band, ink icon with a yellow “!”, text from `store.info`. Example: “Besok tutup, buka lagi Jumat.”

**Header**

- Left: PB monogram (ink square, yellow letters, 8 px radius) + “Pak Bonci”. The header stays short at every width; the hero carries the full warung name. The link keeps the full name in `aria-label`.
- Right: status pill only. No link to `/kelola`.
- Sticky on all sizes, 56 px high, 1 px line bottom.

**Hero**

- Background: `--brand`, 3 px chili top rule, 3 px ink bottom rule. Headline is ink, subcopy and status line are `--ink-soft`.
- Eyebrow: “WARUNG MIE AYAM”, ink, with a 28 px ink rule before it. “Sejak 1980” is the sticker on the photo, not a second eyebrow.
- H1: “Mie Ayam Bakso dan Ceker Pak Bonci”, in display type. The warung name is the headline; the header only carries “Pak Bonci”.
- Subcopy: “Selamat datang di warung Pak Bonci. Dari sini kamu bisa pesan mie ayam. Cek stok dulu, pilih menu, lalu kirim ke WhatsApp warung.”
- CTAs: primary “Lihat menu”, secondary “Tanya warung”.
- Status line: “Buka sekarang · Diperbarui 5 menit lalu” or “Tutup · Bahan habis”. The dot follows the status color. Closed by auto hours reads “Tutup · Sudah lewat jam buka” with the reopen line “Buka lagi: Besok, 10.00” (or “Buka lagi: Senin, 10.00” after the Saturday close).
- Reopen line under the status when closed and an estimate exists: “Buka lagi: Sabtu, 10.00”, 13 px bold ink, indented to align with the status text.
- The last update time sits in the closure panel so the hero stays focused on the reason and the reopen time.
- Visual: 4/3 photo, 5 px ink frame on mobile and 6 px from 900 px, 16 px radius, `8px 8px 0` offset shadow on mobile and `12px 12px 0` from 900 px. Caption “Gerobak di Singosari, Semarang.” in `--ink-soft`. If no photo, the bowl illustration.
- Sticker: “Sejak 1980”, chili fill, 2 px ink border, 8 px radius, display type, rotated -3°, `4px 4px 0` ink shadow, sitting on the photo's bottom-right corner. Exactly one sticker on the page.
- No prices in the hero.

**Closure panel (conditional)**

- `--red-soft` card under the hero, 2 px ink border, 12 px radius, hard ink shadow. The red fill carries the warning; the outline carries the poster.
- Title: “Warung sedang tutup”.
- Reason: the operator's note when the chip was “Lainnya”; otherwise the chip label, plus the note when present. Never print “Lainnya” to customers.
- Reopen estimate: “Buka lagi: Sabtu, 10.00”, 14 px bold ink.
- Last update: “Diperbarui 20 menit lalu”, muted.
- Button: “Tanya warung”.

**Menu section**

- Eyebrow: “MENU HARI INI”.
- H2: “Pilih mie dan pelengkapnya.”
- Note: “Harga per porsi. Total akhir dikonfirmasi warung lewat WhatsApp.”
- Group 1: “Mie”, note “Pilih mie, atur sayur, tambah bakso.”
- Group 2: “Tambahan”, note “Lauk dan pelengkap.”
- Group 3: “Minuman”, note “Dingin atau hangat.”
- All sold out: “Semua menu habis” + “Coba lagi nanti atau tanya warung.”
- Closed: “Menu tetap bisa dilihat. Bisa pesan lagi saat warung buka.” Add buttons say “Tutup”. Under each group: “Bisa pesan lagi saat warung buka.”

**Cara pesan**

- H2: “Pesan dari HP, bayar, lalu ambil di warung.”
- Steps:
  1. “Pilih menu dan jumlahnya.” Bisa tanpa sayur, bisa tambah bakso.
  2. “Isi nama.” Sebut nama itu waktu ambil pesanan.
  3. “Bayar QRIS.” Screenshot buktinya, lalu lampirkan di WhatsApp bersama pesanan.
  4. “Ambil di warung.” Warung balas kalau pesanan sudah siap.
- Note: “Mau makan di tempat atau bayar tunai? Datang langsung ke warung, pesan di sana.”

**Footer**

- Ink background, cream text.
- Warung name, address if configured, WhatsApp link, “Cara bayar” link.
- Small print: “Pesanan dikirim lewat WhatsApp. Halaman ini tidak menerima pembayaran.”
- No link to `/kelola`.

**Cart bar**

- Sticky bottom, ink, cream count, yellow total, 12 px radius.
- Right: yellow button with ink text “Lihat pesanan”.
- Hidden when the cart is empty.
- If the warung closes or items sell out mid-session, the bar stays; checkout explains the block.

**Cart drawer, step 1: Pesananmu**

- Title “Pesananmu”.
- Lines with options and notes.
- “Perkiraan total”.
- Primary “Lanjut isi nama”.
- Secondary “Tambah menu lagi”.
- Empty state if the cart becomes empty.

**Cart drawer, step 2: Lengkapi pesanan**

- Back link “Kembali ke pesanan”.
- Name label “Nama kamu”, helper “Boleh nama panggilan, 2–20 karakter. Tanpa angka.”
- Pickup card, brand-soft fill with ink border, no radio: “Pick up di warung” / “Sebut nama kamu waktu ambil pesanan.” Under it the warung address from `/kelola` and “Buka Google Maps” when configured.
- Note label “Catatan pesanan”, helper “Opsional. Contoh: ambil jam 7 malam. Jangan tulis alamat atau nomor HP di sini.”
- Payment note: “Lanjut ke pembayaran QRIS. Bukti bayar kamu lampirkan sendiri di WhatsApp.”
- Summary: item count + estimated total.
- Primary: “Lanjut bayar”.
- No small print about WhatsApp here; that caveat belongs to the last step.

**Cart drawer, step 3: Bayar dulu**

- Title in the drawer head: “Bayar dulu”. Back link “Kembali ke nama”.
- H3 “Bayar pakai QRIS” in display type, 24 px; lead “Pindai QRIS di bawah, bayar sesuai total, lalu simpan screenshot buktinya.”
- Total strip: brand fill, 2 px ink border, “Yang dibayar” + amount in display type. The amount is the estimated total.
- QRIS frame: dashed line, paper fill, image capped at 240 px. Ghost “Simpan gambar QRIS” under it, using `download`.
- No QRIS: the frame says “QRIS belum tersedia” / “Kirim pesanan dulu. Warung kirim QRIS lewat WhatsApp.” The H3 becomes “Bayar di warung”, and the countdown is skipped because there is nothing to pay yet.
- No file input on this step. The customer takes the screenshot with their own phone.
- Primary is disabled while the countdown runs and reads “Tunggu 5 detik”, counting down once per second. When it reaches zero it becomes “Lanjut ke WhatsApp”. No spinner, no pulse; the number is the whole animation, so `prefers-reduced-motion` needs no special case.
- Countdown ends are announced once through a visually hidden live region, not on every tick.
- Small print: “Sudah bayar? Lanjut untuk buka WhatsApp, lalu lampirkan screenshot bukti di chat itu.”

**Cart drawer, step 4: Kirim pesanan**

- No status badge and no check icon. The app does not track order state, so the screen never claims one. This step is a handoff, not a completion.
- Heading: “Lanjut di WhatsApp”, 20 px display type, left-aligned with the body; no centered badge.
- Subcopy: “Balasan warung masuk di chat itu. Kode di bawah dipakai warung untuk mengenali pesananmu.”
- Code `#A7K2` in display type.
- Instruction line, chili, 13 px: “Pesanan belum masuk ke warung sampai kamu tekan Kirim. Lampirkan bukti bayarnya di WhatsApp.” It never names a control: WhatsApp puts the attach button in a different place on Android, iPhone, and web, so naming one teaches the wrong muscle on the other two.
- One primary: “Kirim ke WhatsApp”. It is an `<a>` to `wa.me`, so it needs no JavaScript.
- Below it a single row of text links, 20 px apart: “Salin pesan” and “Lihat tiket”. Neither is a button.
- The message body lives in a collapsed `<details>` titled “Lihat isi pesan”, so the screen holds one action and one short line instead of a wall of text.
- “Pesan lagi” resets to the menu.

### 6.2 Operator `/kelola`

**Auth shell**

- `--paper` page, centered card, max-width 420 px, 16 px radius, `--shadow-float`.
- PB monogram, “Kelola warung”, helper “Masuk dengan PIN 6 digit.”
- PIN input 56 px, 24 px letter-spacing, centered, `inputmode="numeric"`, `autocomplete="one-time-code"`.
- Setup: PIN + “Ulangi PIN” + “Jangan bagikan PIN ini.”
- Login: “Masuk” + inline error.
- Footer: “Kembali ke menu”.

**Dashboard header**

- “Kelola warung” + status pill + “Keluar” ghost button.
- Sync note: “Perubahan langsung tersimpan. Pembeli melihat status terbaru dalam 60 detik.”
- The customer page refreshes every 60 seconds and when the tab becomes visible again.

**Setup warning (conditional)**

- Yellow banner: “Pengaturan warung belum lengkap.”
- Detail behind a disclosure: WhatsApp number, address, maps, QRIS.
- Operator copy: “Lengkapi dulu sebelum warung dibuka. Halaman ini khusus pengelola.” Do not show raw config keys.

**Status card**

- White panel with a 4 px left border: green when open, chili when closed.
- State: “Warung buka” / “Warung tutup” in 28 px.
- Subline: “Diperbarui 5 menit lalu oleh admin.” Use the actual actor: `admin` → “admin”, `schedule` → “jadwal”, `system`/`menu-sync` → “sistem”, `bot` → “bot”.
- When closed: reason, note, reopen estimate.
- Primary: “Tutup warung” (danger) or “Buka warung” (primary).
- Secondary: “Ubah info tutup” when closed.
- Schedule row (ADR-0015), inside the status card below the status detail: title “Jam otomatis 10.00–17.00” and toggle button “Matikan jam otomatis” / “Nyalakan jam otomatis” (`btn-lg`, ≥ 56 px, ghost). Note line under the title, in priority order: auto off → “Warung cuma buka dan tutup kalau kamu tekan sendiri.”; auto on, store closed, and the hold date is today → “Kamu tutup manual tadi pagi. Buka otomatis hari ini dilewati, besok jalan lagi.”; auto on, store closed, and today is Sunday WIB → “Hari Minggu warung libur. Buka lagi Senin jam 10.00.”; otherwise (including when the warung is open on Sunday) → “Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.”
- Toggling shows toast “Jam otomatis nyala. Senin–Sabtu, buka 10.00, tutup 17.00.” or “Jam otomatis dimatikan.”, with “Gagal mengubah jam otomatis. Coba lagi.” on failure. No confirmation dialog: the toggle is reversible.
- All-sold-out warning: “Semua menu habis. Sebaiknya tutup warung.”

**Kontak warung card (ADR-0011)**

- Title “Kontak warung”. Helper: “Alamat dan nomor WhatsApp yang tampil ke pembeli.”
- Address textarea, 2 rows, max 160 chars, placeholder “Jl. nama jalan, kelurahan, kecamatan, kota”.
- WhatsApp input, `type=tel`, helper “Boleh diawali 0 atau 62. Nomor disimpan dalam format 62.”
- Inline error above the button.
- Button “Simpan kontak”, 56 px, directly under the number field.
- Saving is immediate; toast “Kontak warung disimpan.” Customer links use the value on the next refresh.

**Info card**

- Label “Info di atas menu”.
- Input max 80 chars, counter.
- Helper “Contoh: besok tutup, buka lagi Jumat.”
- Buttons “Simpan info” primary, “Kosongkan info” ghost.
- Preview: the text, or “Belum ada info di atas menu.”

**Stok bahan card**

- Title “Stok bahan”.
- Helper “Tandai bahan yang habis. Menu yang memakai bahan itu ikut habis.”
- Rows: Mie, Ayam, Bakso, Ceker, Pangsit, Sayur.
- Each row: name, switch, status, impact, last update.
- Sayur impact: “Mie tetap dijual tanpa sayur.”
- Ceker impact: “Mie Ayam Ceker, Mie Ayam Bakso Ceker, Ceker ikut habis.”
- Toggle applies immediately; toast with “Urungkan”.

**Menu tanpa stok bahan card**

- Title “Menu tanpa stok bahan”.
- Helper “Kerupuk dan minuman punya stok sendiri. Tandai satu per satu kalau habis.”
- Rows: Kerupuk, Es Teh, Es Jeruk, Teh Hangat, Jeruk Hangat.
- Same switch pattern.

**Menu editor card (ADR-0010)**

- Title “Menu dan harga”. Helper “Ubah nama, keterangan, harga, dan foto. Perubahan langsung tampil ke pembeli.”
- One row per item, including hidden items: 120 px thumbnail with “Ganti foto” upload, name, description with counter, price, category select, component checkboxes, and save/hide/delete actions.
- Hidden items are dimmed; delete opens a confirmation naming the item.
- Below the rows: “Tambah menu baru” form, “Bahan baru” form, hero photo slot, QRIS slot.
- Category label: “Kategori”.
- QRIS helper: “Tampil di halaman cara bayar. Pastikan gambarnya jelas.”
- Every upload button (“Ganti foto”, “Ganti logo”, “Ganti foto besar”, “Ganti QRIS”) opens the photo editor in §5.14. Rotate, zoom, and pan happen before the request.
- Slot helpers keep the shape hint and add “Foto otomatis dikecilkan.” A 4:3 photo dropped into the logo slot is cropped to 1:1, not rejected.
- A phone photo up to 40 MB opens fine; the device downsizes it. Larger files get “Foto terlalu besar untuk dibuka. Pilih foto di bawah 40 MB.”
- A file the browser cannot decode gets “Foto ini belum bisa dibuka. Pakai JPG, PNG, atau WebP.” The old image stays.
- All controls at least 56 px high.

**All menu status (collapsible)**

- `<details>` summary “Lihat status semua menu”.
- Rows: item name, Tersedia/Habis, reason (“Ceker habis”, “Ditandai habis”, “Sayur habis. Menu tetap dijual tanpa sayur”).
- Read-only.

**Security card**

- `<details>` summary “Ubah PIN”.
- Current PIN, new PIN, repeat new PIN.
- Helper “6 digit. Hindari angka berulang atau berurutan.”
- Confirmation: “Sesi di HP lain akan berakhir. Pastikan kamu ingat PIN barunya.”
- Primary “Simpan PIN baru”.

**Footer**

- Warung name, “Kembali ke menu”, version.

### 6.3 Ticket `/tiket`

- Page background `--paper-2`.
- Ticket card centered, max-width 520 px.
- Header: “TIKET PESANAN”, code, name, type, time.
- Dashed divider.
- Items with qty, name, options, notes, line total.
- Total: “Perkiraan total” + amount.
- Payment note: “Sudah dibayar QRIS. Bukti bayarnya dikirim di chat WhatsApp.”
- Pickup card: “Ambil di sini”, the warung address, “Tunjukkan tiket ini atau sebut nama kamu di warung.”, copy and maps buttons. Hidden when neither address nor maps is configured.
- Header type line is always “Pick up di warung”.
- Footer: “Tunjukkan halaman ini ke warung.”
- Actions: “Buka WhatsApp”, “Salin pesan”, “Cetak”, “Lihat cara bayar”, “Kembali ke menu”, “Lihat teks pesan”.
- Empty: “Tiket tidak ditemukan” + “Kembali ke menu”.

### 6.4 Payment `/bayar`

- Back link “Kembali ke tiket”.
- H1 “Bayar pesanan”.
- QRIS card: white, 1 px line, 12 px radius, image centered, max-width 280 px.
- Missing QRIS: “QRIS belum tersedia” + “Minta QRIS ke warung lewat WhatsApp.”
- Steps:
  1. “Pindai QRIS pakai aplikasi bank atau dompet digital.”
  2. “Screenshot bukti pembayarannya.”
  3. “Kirim screenshot itu ke WhatsApp warung, di chat yang sama dengan pesananmu.”
- Order code if available: “Pesanan #A7K2”.
- Transfer note: “Transfer bank: minta detail rekening ke warung lewat WhatsApp.”
- Primary “Kirim bukti lewat WhatsApp”; secondary “Kembali ke tiket”.
- Small print: “Halaman ini tidak memproses pembayaran. Bukti bayar kamu kirim sendiri lewat WhatsApp.”
- `/bayar` is a secondary path. The main flow pays inside the cart drawer.

### 6.5 404

- Big “404” display type.
- “Halaman tidak ditemukan.”
- “Mungkin tautannya salah atau halaman sudah dipindah.”
- “Kembali ke menu” primary.

### 6.6 QR poster `/poster.html`

A standalone, print-only A4 portrait (210 × 297 mm) page, `noindex`, not linked from any customer page. It is not part of the app shell: no header, status pill, or cart. It carries its own stylesheet `/assets/poster.css` and a small external `/assets/poster.js` (CSP-safe, no inline handler) whose only job is wiring “Cetak poster” to `window.print()`. Tokens match the site: paper `#FFF8E8`, ink `#171310`, ink-soft `#4A4038`, brand `#F2B705`, chili `#C62828`, white, plus the self-hosted Archivo Black + Plus Jakarta Sans fonts.

- Toolbar above the sheet on screen only: “Poster QR ukuran A4. Cetak dengan warna, skala 100%.” and button “Cetak poster” (48 px). Hidden in print.
- Sheet: 210 × 297 mm, `--paper` fill, screen-only shadow; `--chili` 5 mm strip across the top; inner padding 14 mm 18 mm 0.
- Eyebrow: “Mie Ayam Bakso dan Ceker Pak Bonci”, uppercase, 4.2 mm, 800 weight, tracking 0.08em, with a 14 mm ink rule before it.
- H1: “Pesan online”, the largest element on the sheet (the poster hangs on the gerobak and is read from a distance), Archivo Black, uppercase, 32 mm, two lines, line-height 0.9, centered.
- Under the H1: “bisa lewat QR ini”, centered, 8.4 mm, 800 weight, “QR ini” in `--chili`.
- QR card centered below: white card, 0.9 mm ink outline, 4 mm radius, 6 mm padding, hard shadow `3.2mm 3.2mm 0 var(--ink)`; QR image `/assets/qr-pesan.svg` at 104 × 104 mm.
- Under the card: helper line “Scan, pilih menu, lalu kirim pesanan ke WhatsApp.” centered, 4.8 mm, 600 weight; below it the URL `mieayampbonci.ravlyr.my.id` in 4.2 mm ink-soft.
- Bottom band, full bleed to the page edges: `--brand` fill with a 1 mm ink top rule, padding 7 mm 18 mm 8 mm. Left: “Buka 10.00–17.00” in display type, 9 mm, with a small line under it “Senin–Sabtu, Minggu libur” (body font, 3.6 mm, 700 weight, 1 mm top margin) in `.band-hours small`. Right: “Ambil di warung” 4.4 mm 800 weight, with small “Makan di tempat juga bisa” 3.6 mm ink-soft.
- Print: `@page { size: A4 portrait; margin: 0; }`, exact color (`print-color-adjust: exact`), toolbar hidden, sheet margin and shadow removed, one page. The printed hours are static; they do not read D1 (ADR-0015).

## 7. State design

| State | Customer | Operator |
|---|---|---|
| Loading | Spinner + “Memuat menu…”, status pill “Memuat” | Centered spinner + “Memuat…”; no layout jump |
| Empty cart | Bowl illustration, “Keranjang masih kosong”, “Pilih menu di atas untuk mulai.” | — |
| Empty ticket | “Tiket tidak ditemukan”, link home | — |
| Closed | Closure panel, add buttons “Tutup”, WA inquiry | Status card red, “Buka warung” primary |
| Sold out item | Greyed card, disabled “Habis” button | Impact text, switch off |
| All sold out | Banner, checkout blocked | Warning in status card; suggest closing |
| Network error | Inline notice + “Coba lagi”; keep last data | Toast “Stok gagal disimpan. Coba lagi.”; revert switch |
| Session expired | — | Login view + “Sesi berakhir. Masuk lagi.” |
| Rate limited | — | “Terlalu banyak percobaan. Coba lagi dalam 15 menit.” |
| WA not configured | WA buttons disabled; copy works | Setup warning |
| QRIS missing | Placeholder + WA link | Setup warning |

## 8. Copy and tone

### 8.1 Rules

- Use “kamu” throughout, including the operator UI. “Ibu” appears only in the WhatsApp greeting.
- Short sentences. One idea per line.
- Use everyday words: “pesan”, “ambil”, “bayar”, “habis”, “buka”, “tutup”, “tunai”, “porsi”.
- Avoid in customer copy: “Silakan”, “Anda”, “Mohon”, “Data”, “Submit”, “Error”, “Loading”, “Transaksi”, “cash”, “via”, “screenshot”, “login”, “reset”, “e-wallet”.
- No em dashes in Indonesian copy. Use a comma, colon, or “=” instead.
- No emoji in WhatsApp messages. Emoji in the UI only if it replaces an icon and is not essential.
- No exclamation marks in error messages.
- No blaming the user. “Coba lagi” instead of “Kamu salah”.
- No fake urgency (“Buruan!”) and no fake scarcity.
- No empty triples (“cepat, mudah, dan terjangkau”). One concrete detail beats three vague adjectives.
- Write claims that are true. “Mie direbus setelah kamu pesan” is allowed; “ceker empuk sampai ke tulang” is not, unless the warung can stand behind it every day.
- One term per concept. Use “pesanan”, “porsi”, “menu”, “bahan”; do not rotate synonyms for variety.
- Use “Kategori”, not “Golongan”. Use “Hapus”, not “Buang”. Use “karakter” for input limits, not “huruf”.

### 8.2 Key strings

| Context | Copy |
|---|---|
| Open status | “Buka” / “Warung buka” |
| Closed status | “Tutup” / “Warung tutup” |
| Loading | “Memuat…” |
| Closed panel title | “Warung sedang tutup” |
| Closed panel body | “Menu tetap bisa dilihat. Bisa pesan lagi saat warung buka.” |
| Sold out | “Habis” |
| All sold out | “Semua menu habis” |
| All sold out body | “Coba lagi nanti atau tanya warung.” |
| Add | “Tambah” |
| Cart | “Lihat pesanan” |
| Empty cart | “Keranjang masih kosong” |
| Checkout title | “Lengkapi pesanan” |
| Checkout step 1 | “Lanjut isi nama” |
| Checkout step 2 | “Lanjut bayar” |
| Payment step title | “Bayar dulu” |
| Payment heading | “Bayar pakai QRIS” |
| Payment heading, no QRIS | “Bayar di warung” |
| Payment amount | “Yang dibayar” |
| Countdown | “Tunggu 5 detik” |
| Payment continue | “Lanjut ke WhatsApp” |
| Checkout success | “Lanjut di WhatsApp” |
| WA caveat | “Pesanan belum masuk ke warung sampai kamu tekan Kirim. Lampirkan bukti bayarnya di WhatsApp.” |
| WA action | “Kirim ke WhatsApp” |
| Copy | “Salin pesan” |
| Ticket | “Lihat tiket” |
| Message fold | “Lihat isi pesan” |
| Pickup | “Pick up di warung” |
| Pickup helper | “Sebut nama kamu waktu ambil pesanan.” |
| Payment note | “Lanjut ke pembayaran QRIS. Bukti bayar kamu lampirkan sendiri di WhatsApp.” |
| Unavailable lines | “Hapus yang habis” |
| Admin close | “Tutup warung” |
| Admin open | “Buka warung” |
| Admin stock | “Stok bahan” |
| Admin available | “Tersedia” |
| Admin unavailable | “Habis” |
| Admin category | “Kategori” |
| Admin info | “Info di atas menu” |
| Admin contact | “Kontak warung” |
| Admin save contact | “Simpan kontak” |
| Admin save | “Simpan info” |
| Admin undo | “Urungkan” |
| Auto hours title | “Jam otomatis 10.00–17.00” |
| Auto hours on button | “Matikan jam otomatis” |
| Auto hours off button | “Nyalakan jam otomatis” |
| Auto hours off note | “Warung cuma buka dan tutup kalau kamu tekan sendiri.” |
| Auto hours hold note | “Kamu tutup manual tadi pagi. Buka otomatis hari ini dilewati, besok jalan lagi.” |
| Auto hours default note | “Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.” |
| Auto hours Sunday note | “Hari Minggu warung libur. Buka lagi Senin jam 10.00.” |
| Auto hours on toast | “Jam otomatis nyala. Senin–Sabtu, buka 10.00, tutup 17.00.” |
| Auto hours off toast | “Jam otomatis dimatikan.” |
| Auto hours failure toast | “Gagal mengubah jam otomatis. Coba lagi.” |
| Scheduled close reason | “Sudah lewat jam buka” |
| Scheduled close estimate | “Besok, 10.00” (Saturday close: “Senin, 10.00”) |
| Poster band left | “Buka 10.00–17.00” + small “Senin–Sabtu, Minggu libur” |
| Session expired | “Sesi berakhir. Masuk lagi.” |
| Generic error | “Ada masalah. Coba lagi.” |

### 8.3 WhatsApp message design

Structure:

1. Greeting: “Halo, Bu. Saya mau pesan di …”
2. Blank line.
3. Code, name, “Ambil: di warung”.
4. Blank line.
5. “Pesanan:”
6. Numbered items with qty, price, options, add-ons, notes.
7. Blank line.
8. “Perkiraan total: Rp…”
9. Blank line.
10. Payment sentence.
11. Polite close: “Tolong cek stok dan total akhirnya. Terima kasih.”

Payment sentences:

- “Sudah saya bayar lewat QRIS. Bukti bayarnya saya kirim di chat ini.”
- The app never attaches the file. The customer sends the screenshot as a separate message in the same chat.

Rules:

- No emoji.
- No markdown tables; WhatsApp renders plain text.
- One item per numbered line; options indented with three spaces.
- Use “=” between item and price. No em dashes.
- Use “x1”, not “×1”.
- Use “Rp12.000”, no space.
- Keep lines under ~40 characters where possible.
- Always include the code and name.
- Always say the total is an estimate.
- Always state the payment timing.
- Greet with “Halo, Bu.”, including the comma.

See `docs/SPEC.md` §12 for the exact templates.

## 9. Assets

| Asset | Path | Spec |
|---|---|---|
| Hero photo | R2 `hero-<version>.ext`, served at `/media/*`; static fallback `public/assets/hero.jpg` | 1600×1200 or 1200×1500, warm natural light, the warung or bowl, under 300 KB, WebP/JPEG. Current static file is a temporary photo of Pak Bonci's gerobak from its FoodMo listing; upload the real one in `/kelola`. |
| Menu item photos | R2 `menu/<item-id>-<version>.ext`, served at `/media/menu/*`; static fallback `public/assets/menu/<item-id>.jpg` | Portrait crops about 480×623, under 80 KB each (uploads accepted up to 2 MB / 2000 px, validated server-side). Current static files are internet placeholders; replace with the warung's own photos before production. |
| Hero fallback | `public/assets/bowl.svg` | Bowl illustration, navy outline, warm food colors, no text. |
| QRIS | R2 `qris-<version>.ext`, served at `/media/*`; static fallback `public/assets/qris.png` | Real QRIS image, high contrast, at least 600×600, never a fake QR. Upload in `/kelola`. |
| Logo / favicon | R2 `logo-<version>.ext` via `GET /favicon`; static fallback `public/assets/favicon.svg` | Square 1:1, at least 512×512, simple mark that reads at 16 px. Upload in `/kelola`; replaces the PB monogram in the header. Fallback is the PB monogram: ink square, yellow letters, `public/assets/favicon.svg`. |
| Fonts | `public/assets/fonts/` | Self-hosted Archivo Black + Plus Jakarta Sans woff2. |
| QR poster | `public/poster.html` + `public/assets/poster.css` + `public/assets/poster.js` + `public/assets/qr-pesan.svg` | A4 portrait print page (`noindex`, not linked from customer pages); SVG QR encodes the production home URL `https://mieayampbonci.ravlyr.my.id/`. See §6.6 and ADR-0015. |

If the hero photo or a menu photo is missing or fails to load, the fallback illustration must look intentional. Do not show a broken image icon. Temporary internet photos must be replaced before launch.

## 10. Accessibility

- Contrast: ink on paper 17.45:1; ink on card 18.16:1; ink-soft on paper 9.53:1; muted on paper 5.87:1; ink on brand 10.16:1; ink-soft on brand 5.55:1; brand on ink 10.16:1; white on chili 5.62:1; white on chili-dark 7.87:1; open status `#0F4A2D` on brand 5.67:1; closed status `#7E1717` on brand 5.71:1; chili link on paper 5.31:1.
- Disabled text may be lower contrast; keep it legible. The disabled hero secondary link uses `#6B5B4A` on the hero field at 4.36:1.
- All interactive elements are reachable by keyboard.
- Focus ring visible on every interactive element.
- Inputs have visible labels, not placeholder-only labels.
- Errors are announced and linked with `aria-describedby`.
- Status changes use `aria-live="polite"`.
- Switch rows use `role="switch"` and `aria-checked`.
- Quantity buttons have accessible names.
- Images have alt text; decorative images are `aria-hidden="true"`.
- Do not rely on color alone.
- Touch targets: 44 px customer, 56 px admin.
- Reduced motion respected.
- Zoom to 200% does not break layout.
- Ticket is readable at arm's length and prints legibly.

## 11. Design QA checklist

- [ ] 360 px viewport: no horizontal scroll, no clipped text, cart bar above safe area.
- [ ] 390 px and 430 px viewports: hero and cards look intentional.
- [ ] 1280 px desktop: hero split, menu grid, cart drawer right panel.
- [ ] Closed state: menu visible, add buttons say “Tutup”, closure panel shows the human reason and “Buka lagi”.
- [ ] All-sold-out state: banner and blocked checkout.
- [ ] Sold-out card: one “Habis” label on the disabled button, no second badge, no color-only signal.
- [ ] Photo card: 96 px thumb on mobile, no overflow at 360 px.
- [ ] Cart: sayur checkbox, bakso stepper, note input, remove, limits.
- [ ] Checkout: name/type/note validation, error messages, WA fallback.
- [ ] Ticket: code readable, items scannable, print styles.
- [ ] `/kelola`: 56 px rows, switch states, impact text, undo toast.
- [ ] Auto hours row: title/button/note states, actor “jadwal” after a scheduled action, toast copy.
- [ ] Poster `/poster.html`: one A4 page, toolbar hidden in print, QR scannable, colors intact at 100% scale.
- [ ] Close/open dialogs: consequence copy, cancel path.
- [ ] PIN setup/login: error states, rate-limit message, 7-day session.
- [ ] Info banner: 80-char limit, wraps cleanly.
- [ ] QRIS page: placeholder behavior when the image is missing.
- [ ] Keyboard-only pass on both customer and admin flows.
- [ ] Reduced-motion pass.
- [ ] No gradients, glassmorphism, halftone, diagonal stripes, or more than one tilted sticker. Cards carry the 2 px ink outline and one hard shadow; the hero photo carries the ink frame, the shadow, and the “Sejak 1980” sticker.
- [ ] Copy pass: one “kamu”, no “Anda”/“Silakan”, no em dash, no “Golongan”/“Bereskan”/“tangkapan layar”/“dimasak dadakan”.
- [ ] Menu placeholders replaced by the warung's own photos before launch.
