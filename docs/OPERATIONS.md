# OPERATIONS — Mie Ayam Bakso Ceker Pak Bonci

How to deploy, configure, update the menu, and recover the warung app.

All commands assume the repository root. Placeholders in angle brackets must be replaced with real values in the deployment environment; never commit them.

## 1. Prerequisites

- Node.js 20 or newer.
- A Cloudflare account with Workers and D1 enabled.
- `wrangler` installed as a dev dependency (`npm install`).
- Access to the WhatsApp number that receives orders.
- The static QRIS image from the warung's bank/e-wallet app.

## 2. First-time setup

### 2.1 Install

```bash
npm install
npx wrangler login
```

### 2.2 Create the D1 database

```bash
npx wrangler d1 create noodle-store
```

Copy the returned `database_id` into `wrangler.jsonc`. Then create the media bucket (§2.8). A minimal working configuration:

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "noodle-store",
  "main": "src/index.js",
  "compatibility_date": "2026-12-05",
  "assets": {
    "directory": "./public",
    "binding": "ASSETS",
    "run_worker_first": true,
    "not_found_handling": "404-page"
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "noodle-store",
      "database_id": "<DATABASE_ID>"
    }
  ],
  "r2_buckets": [
    {
      "binding": "MEDIA",
      "bucket_name": "noodle-store-media"
    }
  ],
  "vars": {
    "STALL_NAME": "Mie Ayam Bakso Ceker Pak Bonci",
    "WA_NUMBER": "[WA_NUMBER]",
    "STALL_ADDRESS": "[STALL_ADDRESS]",
    "MAPS_URL": "[MAPS_URL]"
  }
}
```

`run_worker_first: true` sends every request through the Worker. The Worker handles `/api/*` and forwards everything else to the `ASSETS` binding, which lets it set security headers on HTML and serve `public/404.html` for unmatched paths.

### 2.3 Apply migrations

Local:

```bash
npx wrangler d1 migrations apply noodle-store --local
```

Remote:

```bash
npx wrangler d1 migrations apply noodle-store --remote
```

### 2.4 Configure public values

Public configuration has two layers. The **address and WhatsApp number** are normal content and are edited in `/kelola` → **Kontak warung**; they are stored in D1 `settings` (`stall_address`, `wa_number`) and override deployment config (ADR-0011). The remaining values live in Worker environment variables (not secrets):

| Variable | Example | Notes |
|---|---|---|
| `STALL_NAME` | `Mie Ayam Bakso Ceker Pak Bonci` | Display name. |
| `WA_NUMBER` | `[WA_NUMBER]` | Fallback number, digits only, country code, no `+`. |
| `STALL_ADDRESS` | `[STALL_ADDRESS]` | Fallback pickup address shown in checkout and on the ticket. |
| `MAPS_URL` | `[MAPS_URL]` | Google Maps pin link. |

Set them in `wrangler.jsonc` under `vars` (shown above). They are public by design and are served by `/api/v1/menu`; they are not secrets.

Precedence for the address and number:

1. A `settings` row saved from `/kelola` wins, including an empty string (the operator cleared the field).
2. No `settings` row → the `wrangler.jsonc` value is used.
3. The field is replaced on the next page load; no deploy, no menu sync.

If a value is missing, the app degrades gracefully:

- No WhatsApp number: “Buka WhatsApp” is disabled, copy still works, `/kelola` shows a setup warning.
- No address / `MAPS_URL`: the footer line is hidden, the checkout pickup card shows only the label, and the ticket hides the pickup card.
- No QRIS image: the checkout payment step and `/bayar` explain that the warung sends the QRIS in WhatsApp, and the order can still be sent.

### 2.5 Sync the menu

```bash
npm run menu:sync          # local D1
npm run menu:sync:remote   # remote D1
```

The script validates `menu.json` against `scripts/menu.schema.json`, then upserts components, items, and links. It preserves `is_available` values and operator-edited content (ADR-0010); see §4.

For a fresh local environment, `npm run setup` runs the local migration and menu sync in one step.

### 2.6 Deploy

Manual deploy (any machine with Wrangler logged in):

```bash
npm run deploy
```

Production also deploys automatically through Workers Builds: the GitHub repository `RavLyr/mie-ayam-pak-bonci` is connected to the `mieayampbonci` Worker, so every push to `main` runs a build and then `npx wrangler deploy`.

- Build command: `pnpm run build`, which runs `npm run check`.
- Deploy command: `npx wrangler deploy`.
- Production hostname: `mieayampbonci.ravlyr.my.id`, routed through a custom domain in `wrangler.jsonc`. The `mieayampbonci.ravly.workers.dev` URL also stays available. workers.dev always uses `<worker>.<account-subdomain>.workers.dev`; a bare name is not possible there.
- The build runs on the free plan allowance: 3,000 build minutes per month, one concurrent build. A typical build takes under two minutes.
- Workers Builds overrides the Worker name with the one the repository is connected to. To serve a different `*.workers.dev` name, create the new Worker first and connect the repository to it; editing `name` in `wrangler.jsonc` alone does not rename a deployed Worker.
- Keep `name` in `wrangler.jsonc` equal to the connected Worker so local and CI deploys target the same place.
- Disable preview URLs for pull requests unless needed; they are off in `wrangler.jsonc` (`preview_urls: false`).
- The cron triggers in `wrangler.jsonc` (`triggers.crons`, §2.14) deploy with the Worker; no separate step.

### 2.7 Create the admin PIN

1. Open `https://<worker-domain>/kelola` directly. Customer pages deliberately contain no link to it; bookmark it on the operator's phone.
2. The first visit shows the setup screen.
3. Enter a 6-digit PIN twice. Avoid obvious PINs (`000000`, `123456`, repeated or sequential digits); the app rejects them.
4. Save the PIN somewhere safe (password manager or a written note kept private). There is no email reset.

The PIN is hashed and stored in D1 `settings`. The session secret is generated at the same time.

Do this immediately after the first deploy. Until the PIN is set, anyone who finds `/kelola` can claim it. Do not share the URL before setup is complete. If someone else claims it, recover through D1 (§5.2) and change the PIN.

### 2.8 Create the R2 media bucket

Menu, hero, QRIS, and logo images uploaded from `/kelola` are stored in R2 and served from `/media/*` (ADR-0010). Create the bucket once at first deploy:

```bash
npx wrangler r2 bucket create noodle-store-media
```

The `MEDIA` binding in `wrangler.jsonc` points at that bucket. Create the bucket first: a deploy that binds a missing bucket fails. Local `wrangler dev` emulates R2 automatically once the binding is present.

R2 must be enabled on the account (a payment method on file) even though the free tier covers this workload (10 GB-month storage, 1 million Class A and 10 million Class B operations per month, free egress). Without R2, the app still runs and all images come from the static placeholders in `public/assets/`.

### 2.9 Add the logo and favicon

In `/kelola`, use **Logo warung → Ganti logo** and pick any JPEG/PNG/WebP. The photo editor crops it to 1:1, and the browser re-encodes it under the 2 MB server cap; a 4:3 photo is cropped, not rejected. It is stored as `logo-<version>.<ext>` in R2 and its path is saved in `settings.logo_url`. The same image replaces the `PB` monogram in the header and is served at `GET /favicon`, so the tab icon changes without a redeploy.

Until a logo is uploaded, the app uses `public/assets/favicon.svg` and the `PB` monogram. Browsers cache favicons aggressively; if the old icon lingers after an upload, close the tab or open the site in a private window.

### 2.10 Add the QRIS image

Preferred: in `/kelola`, use **Gambar QRIS → Ganti QRIS** to upload the real QRIS image (JPEG/PNG/WebP, at least 600×600, high contrast). The editor keeps the whole image, caps the longest side at 1000 px, and re-encodes to PNG so the code stays crisp; do not zoom or pan into the white border around the QR. It is stored in R2 as `qris-<version>.<ext>`, its path is saved in `settings.qris_url`, and the payment page uses it without a redeploy. The image never enters git. As a fallback you can still drop a file at `public/assets/qris.png` and redeploy; never commit a real QRIS image to a public repository.

### 2.11 Payment proof on the customer phone

The screenshot never reaches the app. There is no file input on the payment step; the customer takes the screenshot with their own phone, opens the warung's WhatsApp chat from the confirmation step, presses Send, and attaches the image there. Nothing appears in R2, D1, or the Worker logs, and nothing needs cleaning up.

The 5 second countdown on the payment step only paces the flow. It does not check anything.

If a customer says the proof did not arrive, the message itself almost certainly did. Ask them to open the same chat and attach the image, or to send it again from their gallery. There is no server-side record to look up, by design.

### 2.12 Add the hero photo

Preferred: in `/kelola`, use **Foto besar warung → Ganti foto besar** (JPEG/PNG/WebP; the editor crops to 4:3 at 1600×1200 and compresses on the device). It is stored in R2 as `hero-<version>.<ext>`, its path is saved in `settings.hero_url`, and the customer page uses it; no redeploy or menu sync is needed. If no upload exists, the static `public/assets/hero.jpg` is used, and if that is absent, the illustrated bowl fallback.

The current static `hero.jpg` is a temporary placeholder: a customer photo of Pak Bonci's blue gerobak from its FoodMo listing gallery (Mie Ayam Ceker Pak Bonci, Jl. Singosari Raya, Semarang), downloaded 2026-12-06. Replace it with the warung's own photo (1600×1200 or 1200×1500, warm natural light, under 300 KB) before production launch.

### 2.13 Menu item photos

Each item may have a preview photo. The path is `imageUrl` in the public API: `/media/menu/<item-id>-<version>.ext` for photos uploaded in `/kelola` (R2), or a static fallback path under `/assets/menu/` seeded from `menu.json`. The CSP only allows images from this origin, so remote or hotlinked URLs are not supported.

To replace a photo from the phone (preferred):

1. Open `/kelola` → **Menu dan harga** → the item → **Ganti foto**.
2. Pick any JPEG/PNG/WebP photo. The editor opens on a 720×935 portrait frame: rotate, drag, and zoom until the plate sits inside it. The output line shows the final pixels and file size before you commit.
3. Tap **Pakai foto**. The browser re-encodes to WebP under the 2 MB cap and uploads the blob; the server still checks magic bytes, size, and dimensions.
4. The new photo is live immediately (versioned URL, no redeploy). The previous R2 object is deleted best-effort.

The same editor serves the logo, hero, and QRIS slots. It opens files up to 40 MB and refuses anything the browser cannot decode, so the operator never has to re-export by hand.

As a file-based fallback, drop the new photo over `public/assets/menu/<item-id>.jpg` and redeploy, or save it under a new name, update `imageUrl` in `menu.json`, and re-sync.

Current files are temporary internet placeholders downloaded 2026-12-06. Replace all of them with the warung's own photos before production launch:

| Item photo | Source |
|---|---|
| Hero gerobak, `mie-ayam-bakso.jpg`, `ceker.jpg`, `es-teh.jpg` | Real Pak Bonci photos from the warung's FoodMo listing gallery |
| `mie-ayam.jpg` | Wikimedia Commons, "Mie ayam lima ribu rupiah.jpg" by Wiwik P, CC BY-SA 4.0 |
| `pangsit.jpg` | Wikimedia Commons, "Pangsit ayam.jpg" by Wiwik P, CC BY-SA 4.0 |
| `bakso.jpg` | Wikimedia Commons, "Bakso Daging Sapi 2.jpg" by SATELIT BM, CC BY-SA 4.0 |
| `teh-hangat.jpg` | Wikimedia Commons, "RM Indorasa 3 - Teh Hangat 211442.jpg" by Abdul Hanif Arromy, CC BY-SA 4.0 |
| `jeruk-hangat.jpg` | Wikimedia Commons, "Hot orange drink, Surya 88, Yogyakarta.jpg" by Crisco 1492, CC BY-SA 3.0 |
| `kerupuk.jpg` | Wikimedia Commons, "Kerupuk puli kerupuk lempeng.JPG" by Midori, CC BY-SA 3.0 |
| `mie-ayam-ceker.jpg` | Web photo of a Solo mie ayam ceker bowl (kumparan.com); rights not verified |
| `mie-ayam-bakso-ceker.jpg` | Web photo of a mie ayam bakso ceker bowl (Pinterest-hosted); rights not verified |
| `es-jeruk.jpg` | Web photo of an iced orange drink in a glass mug (Jagel seller listing); rights not verified |

### 2.14 Automatic hours (cron)

Auto hours open the warung at 10.00 WIB and close it at 17.00 WIB Monday–Saturday, on by default (ADR-0015). Sunday stays closed by default; the crons are skipped in code that day, and manual control still wins if the operator chooses to open on Sunday. The schedule is two Cloudflare cron triggers in `wrangler.jsonc`; they deploy with `wrangler deploy` and the Workers Builds push to `main` (§2.6). No extra setup, token, or secret.

- `0 3 * * 1-6` UTC = 10.00 WIB opens the warung. Stock resets to available, like a manual open.
- `0 10 * * 1-6` UTC = 17.00 WIB closes the warung with reason “Sudah lewat jam buka” and estimate “Besok, 10.00” (a Saturday close sets “Senin, 10.00” because the next open is Monday). Stock is preserved, like a manual close.
- WIB is UTC+7 with no daylight saving. Convert by adding 7 hours to UTC; both boundaries are computed in `src/schedule.js`. 03:00 and 10:00 UTC fall on the same WIB calendar date, so UTC day-of-week 1–6 is Monday–Saturday in WIB.
- On Sunday WIB, `runSchedule` returns `{ action: 'skipped', reason: 'sunday' }` for both intents before any write (no open, no auto-close, no hold cleanup, no store write). The warung remains closed unless the operator opens it manually.
- The Worker `scheduled` handler calls `runSchedule` and logs `schedule` or `schedule_error` to Worker logs.

Test locally (plain `wrangler dev` does not fire cron triggers):

```bash
npx wrangler dev --test-scheduled
curl "http://localhost:8787/__scheduled?cron=0+3+*+*+1-6"   # 10.00 WIB open, Mon-Sat
curl "http://localhost:8787/__scheduled?cron=0+10+*+*+1-6"  # 17.00 WIB close, Mon-Sat
```

Check `/kelola`: the status card has the row “Jam otomatis 10.00–17.00”. After a scheduled write the last-update actor reads “jadwal” (`updated_by = 'schedule'`). To turn the schedule off, tap “Matikan jam otomatis”; both crons then do nothing and the operator opens and closes manually. Tap “Nyalakan jam otomatis” to resume; turning it back on clears any hold and shows toast “Jam otomatis nyala. Senin–Sabtu, buka 10.00, tutup 17.00.”. The note under the row reads “Buka Senin–Sabtu, 10.00–17.00. Minggu tutup. Kamu tetap bisa buka atau tutup kapan saja.”; on a closed Sunday it reads “Hari Minggu warung libur. Buka lagi Senin jam 10.00.”

What customers see when the schedule closes the warung: `Tutup · Sudah lewat jam buka` in the hero status line, and “Buka lagi: Besok, 10.00” under it and in the closure panel (“Buka lagi: Senin, 10.00” after the Saturday close). Menu and prices stay visible; add buttons and checkout are disabled.

Manual control always wins:

- A manual close before 10.00 WIB (for example at 09.59 because the gas ran out) sets `settings.auto_hold_date` to that WIB date. The 10.00 open that day is skipped and the hold is cleared; `/kelola` explains “Kamu tutup manual tadi pagi. Buka otomatis hari ini dilewati, besok jalan lagi.” A hold from an earlier date is stale and cleared on the next non-Sunday cron run. (A Sunday close before 10.00 writes a Sunday hold date, but the Sunday cron skips before hold cleanup, so it is cleared as stale on Monday.)
- A manual close at or after 10.00 WIB sets no hold, so the next morning's open runs normally.
- Tapping “Buka warung” manually, or turning auto hours back on, clears any hold. Opening manually on Sunday works; the Sunday crons still skip and the warung stays open until closed manually or by the next cron close on Monday at 17.00 WIB.

State lives in D1 `settings`: `auto_hours` (`'1'` on, `'0'` off; missing means on) and `auto_hold_date` (`YYYY-MM-DD` WIB date or empty). `preview_urls: false` is unaffected; the triggers belong to the deployed Worker, not preview URLs.

### 2.15 Print and regenerate the QR poster

`public/poster.html` is a standalone A4 portrait poster (210 × 297 mm), `noindex`, and not linked from any customer page. Its QR is `public/assets/qr-pesan.svg`, which encodes the production home URL `https://mieayampbonci.ravlyr.my.id/`.

To print:

1. Open `https://mieayampbonci.ravlyr.my.id/poster.html` in a desktop browser (local: `http://localhost:8787/poster.html` while `wrangler dev` runs).
2. Tap “Cetak poster” (or Ctrl/Cmd+P).
3. Choose A4, portrait, 100% scale, no margins, and enable background graphics/color. The toolbar hides itself in print.
4. Print, or choose “Save as PDF” to keep a copy.

The brand yellow field and chili strip need color printing; the QR is black on white inside an outlined card and scans from the printed page. Scan the printed sheet once with a phone to confirm it opens the site.

If the domain changes, regenerate the QR and update the printed URL:

```bash
npx --yes qrcode -t svg -e M -o public/assets/qr-pesan.svg "https://<domain>/"
```

Then update the URL text and alt text in `public/poster.html` (and the route in `wrangler.jsonc`), deploy, and reprint. The poster's hours (“Buka 10.00–17.00” with small “Senin–Sabtu, Minggu libur”) are static print: if auto hours are turned off in `/kelola`, or the hours ever change, the poster keeps showing the printed hours until you edit `public/poster.html` and reprint.

### 2.16 Search visibility

Technical SEO lives in the repo (ADR-0016):

- `public/robots.txt` allows `/`, disallows `/api/` and `/kelola`, and points at the sitemap.
- `public/sitemap.xml` lists only the homepage.
- `public/index.html` holds the title, meta description, canonical link, Open Graph tags, Twitter card tags, the static `facebook-domain-verification` meta tag, and the `<!--seo:jsonld-->` marker; `public/bayar.html` holds its canonical link.
- `src/seo.js` builds the `Restaurant` JSON-LD (address, phone, map, hero photo from D1 and deployment config; geo, Instagram, hours as constants: 10:00–17:00 Monday–Saturday, no Sunday). The homepage meta/OG/Twitter descriptions and JSON-LD `description` say “Buka Senin–Sabtu, 10.00–17.00”. `src/index.js` injects the JSON-LD on GET `/`, fills the footer address for non-JS crawlers, and 301s `*.workers.dev` and `/index.html` to the canonical homepage.
- `SITE_URL` in `wrangler.jsonc` `vars` is the canonical origin: `https://mieayampbonci.ravlyr.my.id`.

Change the domain:

1. Update `SITE_URL` in `wrangler.jsonc`.
2. Update the `Sitemap:` line in `public/robots.txt` and the `<loc>` in `public/sitemap.xml`.
3. Update the canonical, `og:url`, `og:image`, and Twitter image URLs in `public/index.html`, and the canonical in `public/bayar.html`.
4. Update the `SITE_URL` constant in `src/seo.js`, the route in `wrangler.jsonc`, and regenerate the poster QR and URL text (§2.15).
5. Deploy, then resubmit the sitemap in Search Console and update the Google Business Profile website link.

Verify locally while `wrangler dev` runs (example port 8791). Wrangler infers the origin from the first configured route by default, so start it with `--infer-origin-from-routes=false` for the Host-header check to reach the Worker:

```bash
npx wrangler dev --local --port 8791 --infer-origin-from-routes=false
curl -i http://127.0.0.1:8791/robots.txt
curl -i http://127.0.0.1:8791/sitemap.xml
curl -s http://127.0.0.1:8791/ | grep -E 'application/ld\+json|rel="canonical"|property="og:'
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" http://127.0.0.1:8791/index.html
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" -H "Host: mieayampbonci.ravlyr.workers.dev" http://127.0.0.1:8791/
```

In production, open view-source on `https://mieayampbonci.ravlyr.my.id/` and confirm the `<script type="application/ld+json">` block shows the current address, WhatsApp number, maps URL, and hero photo after `/kelola` edits, and that `openingHoursSpecification.dayOfWeek` lists Monday–Saturday only. If auto hours ever change, update the hours and days in `src/seo.js`, the meta description in `public/index.html`, and the poster band in `public/poster.html`.

Off-repo checklist (these drive local ranking more than the HTML):

- **Google Business Profile:** claim or create the listing with the exact name “Mie Ayam Bakso Ceker Pak Bonci”, primary category “Mie ayam restaurant” or the closest available, the real address, hours 10.00–17.00 Monday–Saturday (closed Sunday), website link `https://mieayampbonci.ravlyr.my.id/`, the WhatsApp number, and real photos. Ask happy customers for Google reviews. Keep the name, address, and phone identical to the site footer and the map pin.
- **Google Search Console:** add the domain property, verify by DNS TXT record in Cloudflare DNS or by an HTML meta tag, submit `https://mieayampbonci.ravlyr.my.id/sitemap.xml`, and request indexing for `/`.
- **Bing Webmaster Tools:** import the site from Search Console and submit the same sitemap.

Brand searches like “mie ayam pak bonci” depend mainly on the Google Business Profile and on the site being indexed; the site alone does not guarantee first place.

## 3. Routine operations

### 3.1 Daily open

1. Open `/kelola` on the phone.
2. Tap **Buka warung**.
3. Confirm **Buka warung** in the dialog. This sets every active component and item to available.
4. If an ingredient is still out, toggle it off immediately after opening.
5. Update the info banner if there is an announcement.

Auto hours (default on, §2.14) do steps 2–3 at 10.00 WIB Monday–Saturday. Sunday has no automatic open, so the warung stays closed unless you tap **Buka warung** yourself. A manual close before 10.00 WIB holds that day's open; tapping **Buka warung** manually overrides it and clears the hold.

### 3.2 During service

- Ingredient runs out: open **Stok bahan**, toggle the ingredient off. Dependent menu items update automatically.
- Kerupuk or a drink runs out: open **Menu tanpa stok bahan**, toggle the item off.
- Short announcement: edit **Info di atas menu** (max 80 chars) and save.
- Customer pages refresh status and stock within 60 seconds while visible. Checkout always re-checks before sending.
- Mistake: use **Urungkan** in the toast immediately after the toggle.

### 3.3 Closing

1. Tap **Tutup warung**.
2. Pick a reason: Bahan habis, Istirahat, Acara keluarga, Lainnya.
3. Add a note if needed (required for Lainnya).
4. Add a reopen estimate if known, e.g. “Besok pagi, sekitar jam 10”.
5. Confirm.

Closing does **not** reset stock. The next open does.

Auto hours close the warung at 17.00 WIB Monday–Saturday with reason “Sudah lewat jam buka” and estimate “Besok, 10.00”, except on Saturday the estimate is “Senin, 10.00” (§2.14). On Sunday there is no automatic close or open; the warung stays closed by default. A manual close at or after 10.00 WIB leaves the next morning's open alone; a manual close before 10.00 WIB puts that day's open on hold.

### 3.4 Multi-day closure

Use the info banner for the announcement and close with reason + reopen estimate. Example banner: “Tutup 3 hari, buka lagi Senin.”

### 3.5 Operator training (first week)

- Bookmark `/kelola` on the home screen and log in once; the session lasts 7 days. There is no button or link to `/kelola` on the customer pages, by design; customers and the operator use separate surfaces.
- Practice open and close with the confirmation dialogs.
- Practice toggling ceker and sayur; show the customer page impact.
- Set and clear the info banner.
- Show **Kontak warung**: change the address and WhatsApp number, save, and reload the customer page to prove it applied without a deploy.
- Explain the 15-minute lockout and what to do if the PIN is lost.
- Keep the son's number handy for recovery.

## 4. Menu and price updates

Two paths (ADR-0010):

- **Content and photos (daily use):** edit in `/kelola` → **Menu dan harga**. Name, description, price, category, visibility, component links, and photo uploads apply immediately — no git, no redeploy. Hiding an item removes it from the public menu; deleting it hard-deletes the row, its links, and its R2 object, so a later sync cannot resurrect it.
- **Structure (code-owned):** components, the add-on flag, and sort order stay in `menu.json`. Edit `menu.json`, run `npm run menu:sync` locally and check the diff in the app, then `npm run menu:sync:remote`. Sync refreshes structure only; it preserves operator-edited content (`name`, `description`, `price`, `category`, `image_url`) and current `is_available` values. On a first insert it seeds content from `menu.json`.

Address and WhatsApp number are content too, and live in `/kelola` → **Kontak warung** (§2.4). The footer, the order message, the ticket, and `/bayar` all read the same values; saving is immediate and needs no deploy or sync. Clearing a field clears it everywhere: the footer line disappears and the WhatsApp buttons go back to “copy the message” mode. If you only ever change one thing in this app, it will probably be this one.

Rules:

- Do not edit prices in D1 by hand (SQL); use the editor so validation runs.
- Removing an item from `menu.json` marks it inactive; it is not deleted. Deleting in the editor is permanent.
- Syncing preserves current `is_available` values and editor-owned content.
- New items need a unique `id`, a category, and component links if they depend on stock.
- `is_addon` is for items attached to a bowl (bakso). Standalone items must not set it.

### 4.1 Adding a new menu item

```json
{
  "id": "mie-ayam-telur",
  "name": "Mie Ayam Telur",
  "description": "Mie ayam dengan telur rebus.",
  "price": 13000,
  "category": "menu",
  "isAddon": false,
  "components": [
    { "id": "mie", "optional": false },
    { "id": "ayam", "optional": false },
    { "id": "sayur", "optional": true }
  ]
}
```

If the item uses a new ingredient, add the component to `components` first. Do not add integer stock fields. An item may also carry an optional `imageUrl` pointing at `/assets/menu/<item-id>.jpg` as the static fallback; photos uploaded in `/kelola` supersede it (§2.13).

## 5. Admin PIN

### 5.1 Change the PIN

1. Open `/kelola` and log in.
2. Expand **Ubah PIN**.
3. Enter the current PIN, the new PIN, and repeat the new PIN.
4. Save.

Changing the PIN rotates the session secret and logs out every other device.

### 5.2 Forgot the PIN

There is no email or SMS reset. Recovery requires D1 access:

1. Generate a new PIN hash with the same PBKDF2 parameters and a new salt. Use the helper in `scripts/` if present, or run a short Node script with `crypto.pbkdf2Sync`.
2. Update D1 `settings`:
   - `pin_hash`
   - `pin_salt`
   - `pin_iterations`
   - `pin_updated_at`
   - `session_secret` (new random value, to invalidate sessions)
3. Open `/kelola` and log in with the new PIN.

Example (remote D1):

```bash
npx wrangler d1 execute noodle-store --remote --command \
  "UPDATE settings SET value = '<NEW_HASH>' WHERE key = 'pin_hash';"
```

Repeat for each setting. Do not paste real hashes into committed files.

### 5.3 Lost phone

1. From another device, log in to `/kelola` and change the PIN.
2. The session secret rotates, so the lost phone is logged out.
3. If the PIN is unknown, use the D1 recovery procedure.

## 6. Backups

D1 Time Travel keeps 7 days of history on the free tier.

```bash
# List restore points
npx wrangler d1 time-travel info noodle-store

# Restore to a timestamp
npx wrangler d1 time-travel restore noodle-store --timestamp "<ISO-8601>"
```

Export a logical backup:

```bash
npx wrangler d1 export noodle-store --remote --output backup-$(date +%F).sql
```

Backups contain menu data, store status, and settings. They do not contain customer data because none is stored. Treat backups as sensitive: they include the PIN hash and the session secret. Store them privately and delete old copies. R2 media is not part of a D1 export; back it up separately if needed (`wrangler r2 object` / bucket download).

## 7. Troubleshooting

| Symptom | Check |
|---|---|
| Customer page shows “Memuat…” forever | Worker logs; `/api/v1/health`; D1 binding in `wrangler.jsonc`. |
| Menu is empty | Run `npm run menu:sync:remote`; check `menu_items.is_active`. |
| Status does not update | Check `/api/v1/menu` response; check D1 `store_status`; check `updated_at`. |
| “Buka WhatsApp” disabled | No saved number in `/kelola` → **Kontak warung**, and `WA_NUMBER` is missing or still a placeholder; check `/api/v1/menu` → `config.waConfigured`. |
| Pickup address missing | No saved address in `/kelola`, and `STALL_ADDRESS` / `MAPS_URL` missing; check `config`. |
| Saved contacts do not appear | Check `settings` for `stall_address` / `wa_number`; an empty stored value intentionally clears the field. |
| QRIS missing in checkout or `/bayar` | No `qris_url` setting; upload in `/kelola` (§2.10). Checkout still works, it just tells the customer to ask for the QRIS. |
| Cannot log in | PIN wrong, or IP locked for 15 minutes; check `login_attempts`. |
| Session expires immediately | Cookie `Secure` on HTTP localhost; use `wrangler dev` or HTTPS. |
| Admin changes do not persist | D1 write failed; check Worker logs and D1 binding. |
| All menu items show Habis | A shared component (mie/ayam) is off; check **Stok bahan**. |
| Menu card shows the bowl illustration instead of a photo | No R2 object at the `/media/...` path and no static fallback file; re-upload in `/kelola`, or restore `public/assets/menu/<item-id>.jpg` and redeploy. |
| Photo upload rejected | The client normally compresses under 2 MB and 2000 px before sending. If the server still refuses, the browser could not re-encode (old WebView) or the file was forced past the editor; re-export as JPEG/WebP and try again. |
| Old logo still shows in the tab | Browser favicon cache; open the site in a private window or clear site data. Check that `/favicon` redirects to the current `/media/logo-...` path. |
| Uploaded hero or QRIS does not appear | Check `config.heroUrl` / `config.qrisUrl` in `/api/v1/menu`; the page falls back to the static placeholder when the pointer is missing. Re-upload if the R2 object was deleted. |
| Warung still closed after 10.00 WIB | Today is Sunday (the warung is closed by default and the crons skip with `reason: 'sunday'`), auto hours are off in `/kelola`, or a manual close before 10.00 WIB held today's open (`auto_hold_date`); open manually or tap “Nyalakan jam otomatis” (§2.14). |
| Warung did not close at 17.00 WIB | Today is Sunday (no auto-close), auto hours are off, or it was already closed. Check Worker logs for `schedule` / `schedule_error` and `triggers.crons` in `wrangler.jsonc` (§2.14). |
| Printed poster shows old hours or URL | The poster is static print: edit `public/poster.html` and reprint; regenerate `public/assets/qr-pesan.svg` when the domain changes (§2.15). |

## 8. Security checklist

- [ ] `WA_NUMBER`, `STALL_ADDRESS`, `MAPS_URL` are real values either in deployment config or saved once in `/kelola` → **Kontak warung**; check `/api/v1/menu` → `config.*Configured`.
- [ ] No secrets in `wrangler.jsonc`, source, or client code.
- [ ] PIN is 6 digits and not shared.
- [ ] Session cookie is `HttpOnly`, `SameSite=Lax`, `Secure` on HTTPS.
- [ ] Rate limit works: 5 failures per 15 minutes per IP, including under parallel requests; wrong current PINs on the change-PIN form are limited too.
- [ ] Logout revokes the session token; replaying it returns 401.
- [ ] State-changing admin requests require a same-origin `Origin` header.
- [ ] Security headers set: CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`, `frame-ancestors 'none'`, HSTS on HTTPS.
- [ ] All SQL uses prepared statements.
- [ ] Image uploads validated server-side by magic bytes (JPEG/PNG/WebP), ≤ 2 MB, ≤ 2000 px; only `/media/` paths are served publicly.
- [ ] No customer PII in logs or D1.
- [ ] D1 backup/export taken before schema changes.
- [ ] `npm run check` passes.

### 8.1 Audit record (2026-12-06)

Strix 1.7.0 ran in standard mode against the source and a local Worker. It was stopped after the fifth finding; manual review covered the remaining surfaces. Five findings were reported and fixed:

| Finding | Severity | Fix |
|---|---|---|
| Concurrent requests bypassed the login counter; a spoofed `CF-Connecting-IP` bypassed the per-IP budget on non-Cloudflare runtimes | Medium | Atomic counter UPSERT; header trusted only when `request.cf` exists |
| Change-PIN accepted unlimited current-PIN guesses | Medium | Separate `pin:<ip>` bucket with the same 5/15-minute limit |
| Logout left the signed token valid for 7 days | Medium | Logout rotates the session secret and revokes all sessions |
| Missing `Origin` skipped the CSRF check | Low | State-changing admin requests now require a same-origin `Origin` |
| Crafted cart could submit bakso as a standalone line or attach it to drinks | Medium | Checkout rejects standalone add-ons and strips add-ons from non-bowl lines |

Coverage notes reported no issues for SQL injection, DOM XSS, secrets, security headers, or business logic.

Residual risk: a 6-digit PIN is still guessable in principle if an attacker can rotate many source IPs. The per-IP limit is the primary control; add a Cloudflare WAF rate limit on `/api/v1/admin/login` if the deployment sees abuse. `wrangler dev` mocks `request.cf`, so local header spoofing is not a production signal.

## 9. Phase 2 operations (not implemented)

When Phase 2 starts:

1. Add bot endpoints per ADR-0008.
2. Generate a bot token, store only its hash in `settings`, show the plaintext once.
3. Configure the relay (Hermes or provider) with the token and the Worker base URL.
4. Verify `updated_by = 'bot'` appears in `/kelola` after a bot write.
5. Rotate the token by replacing the hash; old token stops working immediately.

Do not connect the bot directly to D1. Do not give the bot the admin PIN.

## 10. Rollback

- **Bad deploy:** `npx wrangler rollback` to the previous version.
- **Bad menu sync:** restore `menu.json` from git, re-run `menu:sync:remote`. Availability values and editor-owned content are preserved (structure only is refreshed).
- **Bad menu edit:** fix it in `/kelola` (edit again, un-hide, or re-upload the photo). Deleting an item in the editor is permanent and cannot be undone by sync.
- **Bad data write:** use D1 Time Travel to restore, or correct the row manually with a prepared statement.
- **Lost PIN:** see §5.2.

## 11. Cost and limits

Phase 1 fits the Cloudflare free tier:

- Workers: 100,000 requests/day.
- D1: 500 MB storage, 5 million rows read/day, 100,000 rows written/day, 7-day Time Travel.
- R2: 10 GB-month storage, 1 million class A operations/month, 10 million class B/month.
- Static assets: free and unlimited.

Monitor usage in the Cloudflare dashboard. If the warung grows beyond the free tier, the next step is a paid Workers plan, not an architecture change.
