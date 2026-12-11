# ADR-0013: Pickup only, QRIS first, proof attached in the order message

- Status: Accepted
- Date: 2026-12-12
- Deciders: Owner
- Related: `docs/SPEC.md` §8.3, §8.6, §8.7, §8.8; `docs/DESIGN.md` §6.1; supersedes the courier parts of ADR-0005 and ADR-0006

## Context

Checkout used to offer two types: pickup and a customer-arranged courier. In practice everything is pickup. The warung is a stall on a street with regulars, the operator hands food across the counter, and customers say their name when they collect. The courier branch only produced extra copy, a second WhatsApp template, an ongkir disclaimer, and a type radio that customers had to read every time.

Payment was also split across two surfaces. The customer sent the order, opened `/bayar` in another tab, scanned the QRIS there, then came back to WhatsApp and attached a screenshot by hand. That is three screens and a manual attach for a Rp11.000 bowl of noodles. Customers skipped the proof, and the operator had to ask for it.

The constraint that shapes the fix: `wa.me` links cannot carry an image. Any proof has to reach WhatsApp through the OS share sheet, not through a URL parameter.

## Decision

**Pickup is the only order type.** The checkout shows a fixed pickup card with the warung address instead of a radio. The WhatsApp message says `Ambil: di warung`, and the customer gives the nickname at the counter.

**Payment happens inside the checkout**, between the name step and the confirmation step:

1. Name and note.
2. Re-validation, then the payment step: QRIS image, estimated total, save-QRIS action, proof picker.
3. Confirmation: code, proof card, message preview, one send action.

**The proof is a share-sheet attachment, not an upload.** The phone decodes the chosen image, scales it to at most 1280 px on the long edge, re-encodes it to WebP (JPEG fallback), caps it near 1.2 MB, and keeps it in a Blob. When `navigator.canShare({ files })` accepts it, the primary action calls `navigator.share({ files, text })` and WhatsApp receives the photo with the order text as the caption. Otherwise the existing `wa.me` path opens and the customer attaches the file manually.

**Nothing is stored.** No Worker route accepts the image, no R2 object is written, no D1 column is added, no log line contains it. The Blob is revoked when the customer starts a new order.

**Cash at pickup stays.** The picker is optional. A customer who skips it gets `Saya bayar tunai di warung waktu ambil.` in the message instead of the QRIS sentence.

## Consequences

### Positive

- One flow from cart to WhatsApp: no second tab, no manual attach on the happy path.
- The order and the proof land in the same WhatsApp thread, so the operator reads stock and payment together.
- One order type removes a decision, a template, and a class of copy (ongkir, courier booking).
- Zero storage means zero privacy surface and zero cleanup: the proof is PII-adjacent and never sits on a server.
- Compression runs on the phone, so the Worker and R2 stay untouched and free.

### Negative

- `navigator.share` with files is not universal. Desktop browsers and older Android builds fall back to `wa.me` plus a manual attach.
- The customer pays the **estimated** total before the warung confirms stock. A sold-out item means a manual refund or a swap, handled in WhatsApp.
- The app still cannot verify that a payment happened. The operator reads the proof by eye, exactly as before.
- A cancelled share sheet leaves the confirmation step open with the cart already cleared. The ticket snapshot and the copy button cover that case.

### Mitigations

- The fallback keeps the proof preview plus a copy button, so a failed share is recoverable without reordering.
- The button label changes with capability: “Kirim pesanan + bukti” versus “Buka WhatsApp”.
- The confirmation screen says the order is not sent until the customer presses Send in WhatsApp.
- The payment step says the proof is used once and not stored, so nobody expects to find it later in the app.
- The warung still confirms the final total in WhatsApp, so a price or stock change has a manual checkpoint.

## Alternatives considered

- **Upload the proof to R2 and link it in the message.** The warung would get a tappable link, but it adds an upload route, storage, retention, and a privacy surface for an image that only needs to survive one share. Rejected by the owner.
- **Base64 the image into the `wa.me` text.** WhatsApp truncates long text parameters and does not render images from text. Rejected as non-functional.
- **Keep the courier type behind a toggle.** The owner confirmed every order is pickup; a hidden branch would rot. Rejected.
- **Require the proof.** Cash customers exist and the warung is physically present. A hard gate loses orders. Rejected.
- **A payment gateway with a webhook.** Real payment state, but fees, onboarding, and reconciliation for Rp11.000 tickets. Out of scope for Phase 1 (ADR-0006).
