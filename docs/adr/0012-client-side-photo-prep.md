# ADR-0012 — Prepare photos on the device before upload

Status: accepted. Date: 2026-12-09. Amends the "no client-side resizing
or cropping" rule in ADR-0010.

## Context

ADR-0010 assumed the operator would upload a photo that already fit the
server cap: JPEG/PNG/WebP, ≤ 2 MB, ≤ 2000 px per side. In practice the
photos come straight from a phone camera. A 12 MP phone photo is 3–6 MB
and 4000 px wide, so every upload was rejected, and the only fix was to
re-export the file on the phone before trying again. That is friction on
the exact device the editor exists for.

Cloudflare Image Resizing would do this server-side, but it is a paid
feature and the project runs on the free tier. Workers cannot decode
JPEG/WebP without a WASM codec, which would add weight and CPU time for
a job the phone can do for free.

## Decision

- **One client-side editor for every image slot.** `public/assets/image-prep.js`
  opens a dialog with a fixed crop frame per slot: logo 1:1 at 1024 px,
  hero 4:3 at 1600×1200, item photo 720×935, QRIS fitted to the uploaded
  image (longest side ≤ 1000 px) so the QR is never cropped by default.
  The operator rotates in 90° steps, zooms 1×–3×, and drags or pinches to
  position the crop. Nothing uploads until “Pakai foto”.
- **The browser re-encodes, the server still validates.** The canvas is
  encoded to WebP (PNG for QRIS, JPEG only where WebP encoding is
  unavailable) at the highest quality that fits under 1.95 MB, with a
  2000 px ceiling. The server keeps its existing magic-byte, size, and
  dimension checks, so the client is an optimisation, not the boundary.
- **Source size is bounded before decode.** The first 256 KB of the file
  is parsed for pixel dimensions; anything above 24 MP or 3200 px on the
  long side is decoded with a resize hint so a 48 MP photo does not
  allocate hundreds of megabytes on a phone. Files over 40 MB are
  refused with a clear message.
- **EXIF orientation is honoured** via `createImageBitmap(...,
  { imageOrientation: 'from-image' })`, with an `<img>` fallback. The
  CSP `img-src` gains `blob:` for that fallback only.

## Alternatives rejected

- **Server-side resizing with Cloudflare Image Resizing**: paid feature,
  and it would still upload the 5 MB original from the phone.
- **A WASM encoder in the Worker**: extra bundle, CPU time, and memory
  for something the browser already does in hardware.
- **Keep rejecting large files**: pushes the re-export problem back to
  the operator, who is standing in the warung with a phone.
- **Crop with CSS only**: `object-fit: cover` can hide the edges but
  cannot rotate a sideways photo, and it does nothing about file size.

## Consequences

- The upload endpoints are unchanged; the payload is smaller than before.
- A browser that cannot encode WebP falls back to JPEG, so a transparent
  logo gets a flat paper backing instead of black. Old WebViews simply
  produce a larger file; the server cap still applies.
- The editor is the only place that knows the per-slot aspect ratios, so
  changing a slot's frame is a one-line change in `PHOTO_KINDS`.
- `npm run check` covers the new module; the manual check stays at 360 px
  with a real phone photo.
