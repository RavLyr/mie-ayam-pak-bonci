# ADR-0010 — Menu editing in `/kelola`, images in R2

Status: accepted. Date: 2026-12-06. Supersedes the editor ban in ADR-0009
and the "/kelola does not edit prices or menu structure" rule in SPEC.

## Context

Phase 1 deliberately had no menu editor: `menu.json` was the source of
truth, synced into D1 by a script, and photo changes required editing a
file and redeploying. The operator (son first, then mother) now needs to
change prices and replace food photos from the phone, without a laptop,
git, or a redeploy. The app must also run 24/7 for the public, so it stays
on Cloudflare Workers (serverless, no server to maintain) rather than a
shared host or VPS, which cannot run this Worker+D1 architecture.

## Decision

- **D1 is the runtime source of truth for menu content.** `/kelola` gains
  a menu editor: per item, name, description, price, category, and the
  serve/hide (`is_active`) state, plus add/remove item. Component links
  and component definitions stay code-owned (`menu.json` + sync), because
  they encode the stock cascade (SPEC §6.3) and a wrong link silently
  breaks availability. The sync script keeps working as the bootstrap and
  the recovery path: it upserts structure (components, links, add-on
  flags, sort order) and must not overwrite operator-edited
  name/description/price/category/image_url on rows that already exist.
  Availability values were already preserved by sync; content now is too.
- **Images live in R2.** Uploads go to the `MEDIA` R2 bucket under
  `menu/<item-id>-<version>.jpg` (hero: `hero-<version>.jpg`, QRIS:
  `qris-<version>.jpg`, logo: `logo-<version>.jpg`). `menu_items.image_url`
  stores `/media/menu/<item-id>-<version>.jpg`; `settings` stores the
  current hero, QRIS, and logo paths. The Worker serves `GET /media/*`
  from R2, falling back to the static placeholder files in
  `public/assets/` when no R2 object exists. Uploads are versioned so a
  replaced photo never serves stale from caches.
  The server validates type (JPEG/PNG/WebP by magic bytes, never the
  client-supplied name), size (≤ 2 MB), and dimensions (≤ 2000 px);
  there is no client-side resizing or cropping — the operator uploads a
  near-square crop and the existing CSS `object-fit: cover` frames it.
- **Security model unchanged.** The shared PIN from ADR-0007 guards every
  new endpoint; state-changing requests still require same-origin
  `Origin`. No new auth surface, no public upload path.

## Alternatives rejected

- **Keep file-based editing**: correct, but requires git + redeploy for a
  price change — the exact friction this change removes.
- **Hostinger shared hosting / VPS**: the app is a Worker + D1 +
  static-assets app; shared PHP hosting cannot run it, and a VPS adds
  patching, TLS, and uptime duties for zero benefit at this scale.
- **Images as blobs in D1**: works, but bloats every menu query and the
  500 MB free-tier budget; R2 exists for exactly this.
- **Editing component links in the UI**: the cascade is the app's core
  correctness property; a mis-tapped link breaks stock silently. It
  stays in `menu.json` where a bad change is reviewable in git.

## Consequences

- Seeding/production: create the `MEDIA` bucket, bind it in
  `wrangler.jsonc`, apply migration `0004`, run the menu sync once (it
  now seeds content), then claim the PIN as before.
- Rollback for a bad menu edit is the admin UI itself (edit again, or
  hide/show); `menu.json` sync remains the structural recovery path.
- The static placeholder photos in `public/assets/menu/` remain the
  graceful fallback until real R2 uploads replace them.

## Amendment 2026-12-07 — versioned slot URLs and the stall logo

The first implementation stored the hero and QRIS under fixed keys
(`hero.jpg`, `qris.png`) while serving them with `Cache-Control: immutable`.
A browser that had loaded the old photo kept it after a replacement, and
the public pages did not read the R2 objects at all. Slots now write
`hero-<version>.<ext>`, `qris-<version>.<ext>`, and `logo-<version>.<ext>`,
and record the public path in `settings` (`hero_url`, `qris_url`,
`logo_url`). The public API returns `heroUrl`, `qrisUrl`, and `logoUrl`;
pages use the static placeholder when a pointer is missing. `GET /favicon`
redirects to the current logo and serves `public/assets/favicon.svg`
otherwise, so the tab icon is operator-editable without a redeploy.
