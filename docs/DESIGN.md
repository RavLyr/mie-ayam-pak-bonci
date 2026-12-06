# DESIGN — Mie Ayam Bakso Ceker Pak Bonci

Status: Phase 1 implemented. Verified locally at 360 px.
Last updated: 2026-12-07. Blue gerobak palette (branch `design/blue-gerobak`).

## 1. Design intent

**Blue gerobak, clean base.** The page should feel like Pak Bonci's blue gerobak at midday: light blue paper, white cards, deep blue signage, chili red accents, navy ink. It should look hand-made and local, not like a SaaS dashboard or a generic food-delivery template.

Three adjectives: **bersih, berani, jujur** — clean, bold, honest.

- Clean: light blue surfaces, white cards, one blue family, red only for danger and sold out.
- Bold: oversized display type, thick borders, hard shadows, sticker badges.
- Honest: status and stock are always visible; no fake urgency, no hidden fees, no misleading photos. Menu photos are real-dish photos; current internet placeholders are replaced by the warung's own photos before production (ADR-0009).

The customer page is a menu, not a landing page. The food and the status come first. Decoration supports them; it does not delay them.

## 2. Principles

1. **Status first.** A customer should know whether the warung is open before reading the menu.
2. **One thumb.** Primary actions sit within reach at the bottom of the screen.
3. **Big targets.** Customer controls are at least 44 px; `/kelola` controls are at least 56 px.
4. **Honest states.** Closed, sold out, loading, and error states are designed, not afterthoughts.
5. **No surprises.** Prices, estimated total, and payment steps are visible before WhatsApp.
6. **Calm under rush.** `/kelola` uses plain labels, immediate feedback, and an undo action.
7. **Local voice.** Indonesian, casual, short. No corporate phrasing.
8. **No generic SaaS.** No gradients, no glassmorphism, no floating dashboard cards with pastel charts. The blue comes from the gerobak, flat and print-like, never a neon tech blue.

## 3. Visual language

### 3.1 Color tokens

| Token | Hex | Use |
|---|---|---|
| `--paper` | `#F4F8FC` | Page background |
| `--paper-2` | `#E7F0F9` | Alternating section background |
| `--card` | `#FFFFFF` | Cards, inputs, drawer |
| `--ink` | `#0E1B2A` | Text, borders, hard shadows |
| `--ink-soft` | `#26384B` | Secondary text |
| `--muted` | `#5B6B7C` | Helper text, timestamps |
| `--line` | `#D3E1EE` | Dividers, subtle borders |
| `--blue` | `#1E5B94` | Primary buttons, links, focus |
| `--blue-dark` | `#17486F` | Footer, cart bar, toast, pressed |
| `--blue-soft` | `#E7F0F9` | Hero, info banner, badges, selected |
| `--chili` | `#C63A2B` | Sold out, errors, accents |
| `--chili-dark` | `#9E2A1E` | Danger button background, error text |
| `--green` | `#237A4B` | Open status pill, available switch |
| `--green-strong` | `#155C3A` | Open status text |
| `--green-soft` | `#E3F4E8` | Open status background |
| `--red-soft` | `#FCE9E6` | Closed/sold-out background |
| `--white` | `#FFFFFF` | Card surfaces |
| `--black` | `#000000` | Print, high-contrast details |

The blue is sampled from the gerobak in `public/assets/hero.jpg` (lit panel around `#234F7A`, shadow around `#0C2D5A`) and lifted to `#1E5B94` so it stays readable on screen.

Rules:

- Primary button: blue background, white text, hard navy shadow. 7.05:1 contrast.
- Secondary button: white background, blue border, blue text, hard navy shadow.
- Danger: `--chili-dark` background, white text.
- Never use color alone for status. Pair with a label and an icon/dot.
- No gradients except the subtle hero halftone and paper texture. Blue is flat; no neon, no glass, no glow.
- Focus ring: 3 px `--blue` outline, 3 px offset. On a blue surface, use a white ring.
- Large surfaces stay light: paper and white. Deep blue is for the footer, cart bar, and buttons only.

### 3.2 Typography

| Role | Family | Weight | Notes |
|---|---|---|---|
| Display | Archivo Black | 400 | Uppercase, tight tracking, line-height 0.92 |
| Body | Plus Jakarta Sans | 400 | 16 px base, 1.55 line-height |
| Label / button | Plus Jakarta Sans | 700 | 14–16 px |
| Heading | Plus Jakarta Sans | 800 | 22–36 px |
| Eyebrow | Plus Jakarta Sans | 700 | 12 px, uppercase, letter-spacing 0.12em |

Scale:

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 12 px | Eyebrow, helper |
| `--text-sm` | 14 px | Labels, meta |
| `--text-base` | 16 px | Body, inputs |
| `--text-lg` | 18 px | Card titles |
| `--text-xl` | 22 px | Section subheads |
| `--text-2xl` | 28 px | Section headings |
| `--text-3xl` | 36 px | Page headings |
| `--text-4xl` | 48 px | Hero mobile |
| `--text-5xl` | 64 px | Hero desktop |
| `--text-6xl` | 80 px | Ticket code desktop |

Mobile hero: 44–56 px. Desktop hero: 72–88 px. Never use display type below 28 px. Never use body text below 14 px.

### 3.3 Spacing, radius, borders, shadow

Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64, 80, 96.

Radius:

- 8 px: small controls, badges.
- 12 px: cards, inputs.
- 16 px: sections, drawer top.
- 24 px: hero panel, pills.
- 999 px: status pill, chips.

Borders:

- 2 px solid ink for interactive cards, buttons, inputs, switches.
- 1 px solid line for dividers and quiet cards.
- Dashed 2 px for ticket perforation.

Shadows:

- Hard shadow: `4px 4px 0 var(--ink)` for menu cards and primary buttons.
- Hero shadow: `8px 8px 0 var(--ink)`.
- Drawer: soft `0 24px 64px rgba(14, 27, 42, 0.28)`.
- Pressed state: translate 2 px and reduce shadow to 2 px.

### 3.4 Texture and decoration

- Hero: light blue background with a subtle halftone dot pattern and two thin diagonal blue stripes.
- Sticker badges: blue or white, 2 px ink border, slight rotation (-4° to -8°), hard shadow.
- Illustration: simple line/solid shapes, 2–3 colors, for empty states and image fallbacks.
- Menu photos: real dish photos served from `/media/menu/*` (R2), falling back to the static crops under `public/assets/menu/`. Portrait crops keep the bowl or glass centered. No decorative stock imagery unrelated to the dish.
- Optional paper grain: very subtle, low opacity, never behind body text.
- Do not use gradients on buttons or cards.

### 3.5 Motion

- Standard: 160 ms ease-out.
- Drawer: 220 ms cubic-bezier(0.22, 1, 0.36, 1) slide on desktop; 140 ms fade on mobile. Mobile Safari misrenders a sliding top-layer dialog, so the mobile sheet fades instead of sliding.
- Modal: 220 ms cubic-bezier(0.22, 1, 0.36, 1).
- Toast: 180 ms.
- Hover lift: translateY(-2px) + shadow grows; desktop only.
- Press: translateY(2px) + shadow shrinks.
- `prefers-reduced-motion: reduce` removes transforms and shortens transitions to 0.01 ms.
- No infinite animations, no bouncing, no parallax.

## 4. Layout

### 4.1 Grid

- Max content width: 1120 px.
- Gutters: 20 px mobile, 32 px tablet, 48 px desktop.
- Mobile-first; breakpoints at 640 px, 900 px, 1200 px.
- Use CSS Grid for menu sections; flex for rows and controls.
- Safe-area insets for the sticky cart bar and drawer: `env(safe-area-inset-bottom)`.

### 4.2 Customer page structure

1. Info banner (conditional).
2. Sticky header: brand + status pill only. Customer pages deliberately contain no link to `/kelola`; the operator opens that URL directly (home-screen bookmark).
3. Hero: headline, subcopy, CTAs, status line, photo/illustration.
4. Closure panel (conditional, when closed).
5. Menu section: heading + three groups.
6. “Cara pesan” section.
7. Footer.
8. Fixed cart bar (when cart has items).
9. Cart drawer / checkout / confirmation.
10. Toast and dialogs.

### 4.3 Desktop behavior

- Hero becomes a two-column split: copy left, photo right.
- Menu mie cards become a 2×2 grid; sides and drinks become 3–4 column grids.
- Cart drawer becomes a right-side panel (420 px) instead of a full-screen sheet.
- Header and hero share the same max width.
- The page should still look intentional at 1280 px, not stretched.

### 4.4 Mobile behavior

- Single column for mie cards; 2 columns for sides and drinks where labels fit.
- Cards with a photo: portrait thumbnail on the left (100 px), text on the right, price and “Tambah” on one row at the bottom. The card height follows the text; the thumbnail stretches to the same height.
- Cart bar sticky at the bottom with safe-area padding, so iOS Safari keeps it attached to the visible viewport.
- Cart drawer is a bottom sheet with a drag handle and a close button.
- Checkout is a two-step flow inside the sheet: “Pesananmu” then “Lengkapi & kirim”.
- Sticky header height: 56 px. Do not hide the status pill on scroll.

## 5. Components

### 5.1 Buttons

| Variant | Background | Text | Border | Use |
|---|---|---|---|---|
| Primary | `--blue` | white | 2 px ink | Add, send, open, confirm |
| Secondary | `--card` | `--blue` | 2 px blue | Copy, back, secondary actions |
| Ghost | transparent | `--ink` | 2 px ink | Cancel, quiet actions |
| Danger | `--chili-dark` | white | 2 px ink | Close warung, remove |
| Link | transparent | `--blue` underline | none | “Lihat tiket”, “Tanya warung” |

Sizes: sm 40 px, md 48 px, lg 56 px. Customer actions use md or lg; all admin actions use lg (56 px). Full-width on mobile for primary checkout actions. Disabled: 40% opacity, no shadow, not-allowed cursor, `aria-disabled="true"`.

### 5.2 Status pill

- Shape: pill, 2 px ink border, 8 px 12 px padding, 13 px bold text.
- Open: green dot + “Buka” + green-soft background.
- Closed: red dot + “Tutup” + red-soft background.
- Loading: gray dot + “Memuat…” + paper background.
- Optional secondary line under the pill: “Diperbarui 5 menit lalu”.
- Never rely on color alone; the word “Buka”/“Tutup” is always present.

### 5.3 Info banner

- Full-width light blue band at the top of the page.
- 2 px ink bottom border.
- Megaphone icon + label “INFO” + text.
- Max 80 chars; wraps to two lines on mobile.
- Not dismissible; it is an announcement, not a cookie banner.

### 5.4 Menu card

- White card, 2 px ink border, 12 px radius, 4 px hard shadow.
- Padding 16 px mobile, 20 px desktop. Cards with a photo use 10 px padding on mobile (12 px from 640 px) so the price and add button share one row at 360 px.
- Photo (when the item has `imageUrl`): portrait thumbnail on the left, 100 px wide on mobile, 124 px from 640 px, 136 px for mie cards from 900 px; 2 px ink border, 10 px radius, stretched to the card height, `loading="lazy"`, alt text is the item name. From 900 px, Tambahan and Minuman cards switch to a top photo (4/3, full card width) because their columns are too narrow for a side thumbnail. A missing or broken photo falls back to the illustrated bowl centered in the same thumbnail frame; items without `imageUrl` render text-only.
- Name: 17–19 px, 800 weight, next to the photo (full card width on text-only cards).
- Description: 13–14 px, muted, max 2 lines (clamped on photo cards).
- Option badge under the description: “Tambahan” on the bakso add-on card, “Habis” when sold out. Mie cards carry no option badge.
- Price: pill at the bottom left of the text column, “Rp” prefix, no space: `Rp11.000`. The add button sits on the same row at the right.
- Add button: 48 px, primary, “Tambah”.
- Sold out: card stays in place, grayscale photo, red “HABIS” stamp rotated -6°, add button disabled with text “Habis”.
- Add-on card (bakso): tag “Tambahan”, disabled button “Pilih di keranjang”, no separate add action. On narrow phones the long button wraps below the price.
- Hover (desktop): lift 2 px, shadow 6 px.
- Focus: visible ring; the whole card is not a button, only the add button is.

### 5.5 Quantity stepper

- 44×44 px buttons, 2 px ink border, white background.
- Number centered, 16 px bold, min-width 32 px.
- Minus disabled at 1; plus disabled at 10 or when the total unit cap is reached.
- Accessible labels: “Kurangi jumlah”, “Tambah jumlah”.

### 5.6 Switch (admin)

- Whole row is a button with `role="switch"` and `aria-checked`.
- Track: 56×32 px, 2 px ink border, 999 px radius.
- Thumb: 24 px white circle with 2 px ink border.
- On: green track, thumb right. Off: `--line` track, thumb left.
- Label: “Tersedia” / “Habis” next to the switch.
- Row height: at least 64 px.
- Disabled during request; show a small spinner in the thumb.
- Impact text below the row: 13 px muted.

### 5.7 Chips

- Height 44 px customer, 56 px admin; 2 px ink border, 999 px radius, 14 px bold.
- Unselected: white background, ink text.
- Selected: blue background, white text.
- Used for closure reasons and order type. Radio semantics (`role="radio"` or native radio inside a label).

### 5.8 Inputs and textareas

- Height 52 px customer, 56 px admin; 2 px ink border, 12 px radius, white background.
- Font-size 16 px (prevents iOS zoom).
- Label above, 14 px bold; helper below, 13 px muted; error below, 13 px chili.
- Focus: blue border + blue ring.
- Error: chili border + `aria-invalid="true"` + error text linked by `aria-describedby`.
- Character counter on the right for limited fields (info, notes).
- No placeholder-only labels.

### 5.9 Cart line

- White card, 1 px line border, 12 px radius.
- Top row: item name + line total; quantity stepper on the right.
- For mie lines, the quantity applies the same sayur/add-on/note to every bowl in the line; the add-on stepper is per bowl and the line total multiplies by quantity.
- Options: sayur toggle (checkbox styled as a chip), bakso stepper, note input.
- Remove: small ghost button with trash icon, 44 px target.
- Divider between lines.
- Empty state: bowl illustration + “Keranjang masih kosong” + “Lihat menu”.

### 5.10 Drawer / bottom sheet

- Mobile: fixed bottom, width 100%, height 92vh (92dvh where supported), rounded top 20 px, 2 px ink border top, drag handle. The sheet keeps its height and the body scrolls, so a mobile browser cannot collapse it.
- Focus moves to the sheet when it opens; the close button shows a focus ring only for keyboard use.
- Desktop: fixed right, width 420 px, height 100vh, border-left 2 px ink.
- Backdrop: `rgba(23, 19, 15, 0.55)`.
- Focus trap; Escape closes; body scroll locked.
- When an input is focused, scroll it above the on-screen keyboard and keep the footer action reachable.
- Header: title + close button (44 px).
- Footer: sticky action area with safe-area padding.

### 5.11 Toast

- Deep blue background, white text, 16 px radius, 2 px ink border, white action link.
- Position: bottom center, above the cart bar/safe area.
- Auto-dismiss after 6 s; pause on hover/focus.
- `role="status"`, `aria-live="polite"`.
- Action example: “Ceker habis. 3 menu ikut habis. Urungkan.”

### 5.12 Dialog

- Mobile: bottom sheet; desktop: centered card, max-width 480 px.
- Cream background, 2 px ink border, 20 px radius, hard shadow.
- Title 22 px, body 15 px, actions stacked on mobile and inline on desktop.
- Destructive actions use danger styling and a clear consequence sentence.

### 5.13 Ticket

- Max-width 520 px, centered, white card, 2 px ink border, 20 px radius, 8 px hard shadow.
- Perforated top and bottom edges using CSS radial gradients.
- Code: 48–64 px display type, letter-spacing 0.08em.
- Dashed divider between header and items.
- Items: qty × name, options on a second line, notes in italic/muted.
- Total: large, right-aligned, with “Perkiraan total” label.
- Footer: “Tunjukkan halaman ini ke warung.” in 16 px bold.
- Print styles: white background, black text, no shadow, hide action buttons.

## 6. Page specs

### 6.1 Customer menu `/`

**Info banner (conditional)**

Light blue band, megaphone icon, text from `store.info`. Example: “Besok tutup, buka lagi Jumat.”

**Header**

- Left: PB monogram (blue square, white letters, ink border) + “Pak Bonci” on mobile; the full “Mie Ayam Bakso Ceker Pak Bonci” on desktop.
- Right: status pill only. There is no link to `/kelola` anywhere on customer pages; customers and the operator use separate surfaces, and the operator opens `/kelola` directly.
- Sticky on mobile; static on desktop if the hero already shows status. Keep the status pill visible either way.

**Hero**

- Background: `--blue-soft` with halftone dots and two thin diagonal blue stripes.
- Eyebrow: “WARUNG MIE AYAM”.
- H1: “Mie ayam panas, ceker empuk.”
- Subcopy: “Dimasak dadakan, kuahnya panas, ceker yang empuk sampai ke tulang. Cek stok, pesan dari HP, ambil di warung atau pakai kurir.”
- CTAs: primary “Lihat menu”, secondary “Tanya warung”.
- Status line: “Buka sekarang · Diperbarui 5 menit lalu” or “Tutup · Bahan habis · Diperbarui 5 menit lalu”.
- Visual: photo frame with 2 px ink border, 8 px hard shadow, rotated sticker “Panas terus”. If no photo, use the illustrated bowl with steam and chili.
- Do not put prices in the hero.

**Closure panel (conditional)**

- Red-soft card under the hero, 2 px chili border.
- Title: “Warung sedang tutup”.
- Reason: “Bahan habis” / “Istirahat” / “Acara keluarga” / custom. Omit the line when no reason is set (initial seeded state).
- Note if present.
- Reopen estimate if present: “Perkiraan buka: besok pagi, sekitar jam 10”.
- Last update: “Diperbarui 20 menit lalu”.
- Button: “Tanya warung” (secondary/ghost).

**Menu section**

- Eyebrow: “MENU HARI INI”.
- H2: “Pilih mangkukmu.”
- Note: “Harga belum termasuk ongkir. Pembayaran setelah warung mengonfirmasi total akhir.”
- Group 1: “Mie” — four cards, 1 column mobile / 2 columns desktop.
- Group 2: “Tambahan” — ceker, pangsit, bakso (add-on card), kerupuk.
- Group 3: “Minuman” — es teh, es jeruk, teh hangat, jeruk hangat.
- All-sold-out banner above the groups: “Semua menu habis. Coba lagi nanti atau tanya warung.”
- If the store is closed, a banner above the groups says “Menu tetap bisa dilihat. Pesanan belum bisa dikirim sampai warung buka.”, add buttons are disabled, and a small line appears under each group: “Warung tutup. Pesanan belum bisa dikirim.”

**Cara pesan**

Four numbered steps with simple icons:

1. “Pilih menu dan jumlahnya.”
2. “Isi nama, pilih ambil sendiri atau kurir.”
3. “Kirim pesanan lewat WhatsApp. Warung membalas total akhir dan ketersediaan menu.”
4. “Bayar tunai/QRIS/transfer, lalu ambil atau tunggu kurir.”

Note under step 4: “Kamu pesan kurir sendiri setelah total dikonfirmasi.”

**Footer**

- Deep blue background, light text.
- Warung name, address if configured, WhatsApp link, “Cara bayar” link. No link to `/kelola`.
- Small print: “Pesanan lewat WhatsApp. Tidak ada pembayaran di halaman ini.”

**Cart bar**

- Fixed bottom, deep blue background, white price, white count.
- Left: “2 item” + “Rp25.000”.
- Right: white button with deep blue text “Lihat pesanan”.
- If the store closes or items sell out mid-session, the bar still shows the cart; checkout explains the block.
- Hidden when the cart is empty.

**Cart drawer — step 1: Pesananmu**

- Title: “Pesananmu”.
- Lines with options and notes.
- Perkiraan total.
- Primary: “Lanjut isi nama”.
- Secondary: “Tambah menu lagi” (closes drawer, scrolls to menu).
- Empty state if the cart becomes empty.

**Cart drawer — step 2: Lengkapi & kirim**

- Back link: “Kembali ke pesanan”.
- Name input, label “Nama kamu”, helper “Boleh nama panggilan, 2–20 huruf. Tanpa angka.”
- Type cards:
  - “Ambil sendiri” — “Datang ke warung, bayar di tempat.”
  - “Kurir instan” — “Kamu pesan GoSend/GrabExpress/Maxim setelah total dikonfirmasi.”
- Order note, label “Catatan pesanan”, helper “Opsional. Contoh: jemput jam 7 malam. Jangan tulis alamat atau nomor HP di sini.”
- Payment note: “Bayar setelah warung mengonfirmasi total. Untuk kurir, bayar dulu sebelum kurir dipesan.”
- Summary: item count + estimated total.
- Primary: “Kirim lewat WhatsApp”.
- Small print: “Pesanan belum masuk sampai kamu menekan Kirim di WhatsApp.”

**Cart drawer — step 3: Siap dikirim**

- Check icon + “Pesanan siap dikirim”.
- Subcopy: “Cek pesan, lalu kirim ke WhatsApp warung.”
- Code: `#A7K2` in display type.
- Message preview in a `<pre>` block, max-height 40vh, scrollable, 14 px.
- Note: “Pesanan belum masuk ke warung sampai kamu menekan Kirim di WhatsApp.”
- Primary: “Buka WhatsApp”.
- Secondary: “Salin pesan”.
- Ghost: “Lihat tiket”.
- Small print: “Kalau WhatsApp tidak terbuka, salin pesan dan kirim manual.”
- “Pesan lagi” link resets to the menu.
- Courier address and payment details live on the ticket page, not in the drawer.

### 6.2 Operator `/kelola`

**Auth shell**

- Cream page, centered card max-width 420 px.
- PB monogram, “Kelola warung”, short helper.
- PIN input: 6 digits, 24 px letter-spacing, centered, `inputmode="numeric"`, `autocomplete="one-time-code"`.
- Primary button full width.
- Setup: PIN + “Ulangi PIN” + warning “Jangan bagikan PIN ini.”
- Login: “Masuk” + error inline.
- Footer: “Kembali ke menu”.

**Dashboard header**

- “Kelola warung” + status pill + “Keluar” ghost button.
- Last sync note: “Perubahan langsung tersimpan. Pembeli melihat status terbaru dalam 60 detik.”

**Setup warning (conditional)**

- Yellow banner: “Pengaturan warung belum lengkap.”
- Detail behind a disclosure: WA number, address, maps, QRIS.
- Copy for the operator: “Hubungi pengelola untuk melengkapi.” Do not show raw config keys to the mother.

**Status card**

- Large panel: green-soft when open, red-soft when closed.
- State: “Warung buka” / “Warung tutup” in 28 px.
- Subline: “Diperbarui 5 menit lalu oleh admin.” Use the actual actor: `admin` → “admin”, `system`/`menu-sync` → “sistem”, `bot` → “bot”.
- When closed: reason, note, reopen estimate.
- Primary action: “Tutup warung” (danger) or “Buka warung” (primary).
- Secondary: “Ubah info tutup” opens the close dialog only when closed.

**Kontak warung card (ADR-0011)**

- Title: “Kontak warung”. Helper: “Alamat dan nomor WhatsApp yang tampil ke pembeli. Simpan di sini, tanpa perlu deploy.”
- Address textarea, 2 rows, max 160 chars, placeholder “Jl. nama jalan, kelurahan, kecamatan, kota”.
- WhatsApp input, `type=tel`, helper: “Boleh diawali 0 atau 62. Nomor disimpan dalam format 62.”
- Inline error line above the button for a bad number or a too-long address.
- Button: “Simpan kontak”, full width, 56 px.
- Saving is immediate; toast “Kontak warung disimpan.” The customer footer and order links use the value on the next refresh.

**Info card**

- Label: “Info di atas menu”.
- Input max 80 chars, counter.
- Helper: “Contoh: besok tutup, buka lagi Jumat.”
- Buttons: “Simpan info” primary, “Kosongkan info” ghost.
- Preview: the text itself, or “Belum ada info di atas menu.” when empty.

**Stok bahan card**

- Title: “Stok bahan”.
- Helper: “Tandai bahan yang habis. Menu yang memakai bahan itu otomatis ikut habis.”
- Rows: Mie, Ayam, Bakso, Ceker, Pangsit, Sayur.
- Each row: name, switch, status text, impact text, last update.
- Sayur impact: “Mie tetap dijual tanpa sayur.”
- Ceker impact: “Mie Ayam Ceker, Mie Ayam Bakso Ceker, Ceker ikut habis.”
- Toggle applies immediately; toast with “Urungkan”.

**Menu tanpa stok bahan card**

- Title: “Menu tanpa stok bahan”.
- Helper: “Kerupuk dan minuman tidak ikut stok bahan. Tandai satu per satu kalau habis.”
- Rows: Kerupuk, Es Teh, Es Jeruk, Teh Hangat, Jeruk Hangat.
- Same switch pattern.

**Menu editor card (ADR-0010)**

- Title: “Menu dan harga”. Helper: “Ubah nama, keterangan, harga, dan foto. Perubahan langsung tampil ke pembeli.”
- One editor row per item (including hidden ones): photo thumbnail (120 px, 180 px tall on phones ≤ 480 px) with “Ganti foto” upload label, then name, description with counter, price, category select, required/optional component checkboxes (“boleh tidak pakai”, only `sayur` enabled as optional), and Simpan / Sembunyikan-Tampilkan / Hapus actions.
- Hidden items are dimmed and labeled through the toggle action; delete opens a confirmation dialog naming the item.
- Below the rows: “Tambah menu baru” form (short id, name, price, category, description), “Bahan baru” form (short id + name), and the hero/QRIS photo slots with previews.
- All controls ≥ 56 px high (admin); upload inputs are visually hidden but reachable through their labels.

**All menu status (collapsible)**

- `<details>` summary: “Lihat status semua menu”.
- Rows: item name, Tersedia/Habis, reason (“Ceker habis”, “Ditandai habis”, “Sayur habis. Menu tetap dijual tanpa sayur”).
- Read-only.

**Security card**

- `<details>` summary: “Ubah PIN”.
- Current PIN, new PIN, repeat new PIN.
- Helper: “6 digit. Hindari angka berulang atau berurutan.”
- Confirmation: “Sesi di HP lain akan berakhir. Pastikan PIN baru sudah dicatat.”
- Primary: “Simpan PIN baru”.

**Footer**

- “Mie Ayam Bakso Ceker Pak Bonci” + “Kembali ke menu” + version.

### 6.3 Ticket `/tiket`

- Page background `--paper-2`.
- Ticket card centered, max-width 520 px.
- Header: “TIKET PESANAN” eyebrow, code huge, name, type, time.
- Dashed divider.
- Items with qty, name, options, notes, line total.
- Total block: “Perkiraan total” + amount.
- Payment note: “Bayar setelah total akhir dikonfirmasi. Kurir: bayar dulu sebelum kurir dipesan.”
- Courier card if applicable: address + copy + maps.
- Footer: “Tunjukkan halaman ini ke warung.” + actions.
- Actions: “Buka WhatsApp” primary, “Salin pesan” secondary, “Cetak” ghost, “Lihat cara bayar” ghost, “Kembali ke menu” link, “Lihat teks pesan” disclosure.
- Empty state: “Tiket tidak ditemukan” + “Kembali ke menu”.

### 6.4 Payment `/bayar`

- Header: back link “Kembali ke tiket”.
- H1: “Bayar pesanan”.
- QRIS card: white, 2 px ink border, 12 px radius, QR image centered, max-width 280 px.
- If QRIS image missing: placeholder with “QRIS belum dipasang” and “Minta QRIS ke warung lewat WhatsApp.”
- Steps:
  1. “Pindai QRIS pakai aplikasi bank atau dompet digital.”
  2. “Ambil tangkapan layar bukti pembayaran.”
  3. “Kirim bukti ke WhatsApp warung.”
- Order code if available: “Pesanan #A7K2”.
- Transfer note: “Transfer bank: minta detail rekening ke warung lewat WhatsApp.”
- Primary: “Kirim bukti lewat WhatsApp”.
- Secondary: “Kembali ke tiket”.
- Small print: “Nominal sesuai total akhir dari warung. Halaman ini tidak memproses pembayaran.”

### 6.5 404

- Big “404” display type.
- “Halaman tidak ditemukan.”
- “Mungkin tautannya salah atau halaman sudah dipindah.”
- “Kembali ke menu” primary.

## 7. State design

| State | Customer | Operator |
|---|---|---|
| Loading | Skeleton cards, status pill “Memuat…” | Centered spinner + “Memuat…”; no layout jump |
| Empty cart | Bowl illustration, “Keranjang masih kosong”, “Lihat menu” | — |
| Empty ticket | “Tiket tidak ditemukan”, link home | — |
| Closed | Closure panel, disabled add buttons, WA inquiry | Status card red, “Buka warung” primary |
| Sold out item | “HABIS” stamp, disabled button | Impact text, switch off |
| All sold out | Banner, checkout blocked | Warning in status card; suggest closing |
| Network error | Inline notice + “Coba lagi”; keep last data | Toast “Stok gagal disimpan. Coba lagi.”; revert switch |
| Session expired | — | Login view + “Sesi berakhir. Masuk lagi.” |
| Rate limited | — | “Terlalu banyak percobaan. Coba lagi dalam 15 menit.” |
| WA not configured | “Buka WhatsApp” disabled; copy works | Setup warning |
| QRIS missing | Placeholder + WA link | Setup warning |

## 8. Copy and tone

### 8.1 Rules

- Use “kamu” throughout, including the operator UI. “Ibu” appears only in the WhatsApp greeting.
- Short sentences. One idea per line.
- Use everyday words: “pesan”, “ambil”, “bayar”, “habis”, “buka”, “tutup”, “tunai”.
- Avoid in customer copy: “Silakan”, “Anda”, “Mohon”, “Data”, “Submit”, “Error”, “Loading”, “Transaksi”, “cash”, “via”, “screenshot”, “login”, “reset”, “e-wallet”.
- No em dashes in Indonesian copy. Use a comma, colon, or `=` instead.
- No emoji in WhatsApp messages. Emoji in the UI only if it replaces an icon and is not essential.
- No exclamation marks in error messages.
- No blaming the user. “Coba lagi” instead of “Kamu salah”.
- No fake urgency (“Buruan!”) and no fake scarcity.

### 8.2 Key strings

| Context | Copy |
|---|---|
| Open status | “Buka” / “Warung buka” |
| Closed status | “Tutup” / “Warung tutup” |
| Loading | “Memuat…” |
| Closed panel title | “Warung sedang tutup” |
| Closed panel body | “Menu tetap bisa dilihat. Pesanan belum bisa dikirim sampai warung buka.” |
| Sold out | “Habis” / “Habis hari ini” |
| All sold out | “Semua menu habis” |
| All sold out body | “Coba lagi nanti atau tanya warung.” |
| Add | “Tambah” |
| Cart | “Lihat pesanan” |
| Empty cart | “Keranjang masih kosong” |
| Checkout step 1 | “Lanjut isi nama” |
| Checkout step 2 | “Kirim lewat WhatsApp” |
| Checkout success | “Pesanan siap dikirim” |
| WA caveat | “Pesanan belum masuk sampai kamu menekan Kirim di WhatsApp.” |
| Copy | “Salin pesan” |
| Ticket | “Lihat tiket” |
| Courier | “Kurir instan” |
| Pickup | “Ambil sendiri” |
| Payment note | “Bayar setelah total akhir dikonfirmasi.” |
| Admin close | “Tutup warung” |
| Admin open | “Buka warung” |
| Admin reset | “Buka warung” |
| Admin stock | “Stok bahan” |
| Admin available | “Tersedia” |
| Admin unavailable | “Habis” |
| Admin info | “Info di atas menu” |
| Admin contact | “Kontak warung” |
| Admin save contact | “Simpan kontak” |
| Admin save | “Simpan info” |
| Admin undo | “Urungkan” |
| Session expired | “Sesi berakhir. Masuk lagi.” |
| Generic error | “Ada masalah. Coba lagi.” |

### 8.3 WhatsApp message design

Structure:

1. Greeting: “Halo, Bu. Saya mau pesan di …”
2. Blank line.
3. Code, name, type.
4. Blank line.
5. “Pesanan:”
6. Numbered items with qty, price, options, add-ons, notes.
7. Blank line.
8. “Perkiraan total: Rp…”
9. “Belum termasuk ongkir.” (courier only)
10. Payment sentence.
11. Polite close.

Rules:

- No emoji.
- No markdown tables; WhatsApp renders plain text.
- One item per numbered line; options indented with three spaces.
- Use `=` between item and price. No em dashes.
- Use `x1`, not `×1`.
- Use `Rp12.000`, no space.
- Keep lines under ~40 characters where possible.
- Always include the code and name.
- Always say the total is an estimate.
- Always state the payment timing.
- Greet with “Halo, Bu.”, including the comma.

See `docs/SPEC.md` §12 for the exact templates.

## 9. Assets

| Asset | Path | Spec |
|---|---|---|
| Hero photo | `public/assets/hero.jpg` | 1600×1200 or 1200×1500, warm natural light, the warung/bowl, <300 KB, WebP/JPEG. Current file is a temporary placeholder photo of Pak Bonci's gerobak from its FoodMo listing |
| Menu item photos | R2 `menu/<item-id>-<version>.ext`, served at `/media/menu/*`; static fallback `public/assets/menu/<item-id>.jpg` | Portrait crops about 480×623, under 80 KB each (uploads accepted up to 2 MB / 2000 px, validated server-side). Current static files are internet placeholders (see OPERATIONS §2.11); replace with the warung's own photos before production |
| Hero fallback | `public/assets/bowl.svg` | Illustrated bowl, 3 colors, 2 px ink lines, no text |
| QRIS | `public/assets/qris.png` | Real QRIS image, high contrast, at least 600×600, never a fake QR |
| Favicon | `public/assets/favicon.svg` | PB monogram, blue square, ink border |
| Fonts | `public/assets/fonts/` | Self-hosted Archivo Black + Plus Jakarta Sans woff2 |

If the hero photo or a menu photo is missing or fails to load, the fallback illustration must look intentional. Do not show a broken image icon. Temporary internet placeholder photos must be replaced with the warung's own photos before production launch.

## 10. Accessibility

- Contrast: body text ink on paper ≥ 12:1; white on blue ≥ 7:1; white on chili-dark ≥ 7:1.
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
- [ ] Closed state: menu visible, add buttons disabled, closure panel readable.
- [ ] All-sold-out state: banner and blocked checkout.
- [ ] Sold-out card: stamp visible, button disabled, no color-only signal.
- [ ] Cart: sayur toggle, bakso stepper, note input, remove, limits.
- [ ] Checkout: name/type/note validation, error messages, WA fallback.
- [ ] Ticket: code readable, items scannable, print styles.
- [ ] `/kelola`: 56 px rows, switch states, impact text, undo toast.
- [ ] Close/open dialogs: consequence copy, cancel path.
- [ ] PIN setup/login: error states, rate-limit message, 7-day session.
- [ ] Info banner: 80-char limit, wraps cleanly.
- [ ] QRIS page: placeholder behavior when the image is missing.
- [ ] Keyboard-only pass on both customer and admin flows.
- [ ] Reduced-motion pass.
- [ ] No SaaS aesthetic (gradients, glassmorphism, neon blue), no misleading stock photos; menu placeholders replaced by the warung's own photos before launch.
