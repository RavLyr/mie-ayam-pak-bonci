# ADR-0014: The customer attaches the proof inside WhatsApp; cash leaves the online flow

- Status: Accepted
- Date: 2026-12-12
- Deciders: Owner
- Related: `docs/SPEC.md` §8.5–§8.8, §12; `docs/DESIGN.md` §6.1; supersedes the proof-transport decisions of ADR-0013 and the cash parts of ADR-0006

## Context

ADR-0013 put a proof picker inside the payment step and handed the file to
`navigator.share({ files, text })`, so the photo would ride into WhatsApp as the
caption of the order message. It worked, but the flow it produced had three
problems the owner kept running into.

**The share sheet asks the customer to choose twice.** The OS sheet asks which app
to use, then WhatsApp asks which chat. The warung's number is known, yet the
customer still has to search for it in a contact list. For a Rp11.000 bowl of
noodles that is a lot of hesitation at the most fragile moment of the order.

**The confirmation screen had four calls to action.** A share button, a WhatsApp
button, a copy button, and a ticket link, plus a proof card, a full message
preview, and two lines of help text. Two of them were primary buttons stacked on
top of each other, because the code was covering two delivery mechanisms at once:
share-with-file when the browser supported it, `wa.me` when it did not. The UI was
explaining its own fallback chain to the customer.

**Cash made the whole thing branch.** Because the picker was optional, `hasProof`
decided the wording of the WhatsApp message, the wording of the ticket, and the
copy on the confirmation step. "Lewati kalau bayar tunai" told the customer,
inside the checkout, that there was an exit. A customer who intends to pay cash is
standing at the warung already; they do not need a delivery-style order. The
online flow should serve the customer who is far away and paying by transfer.

Two facts settled the alternative. A `wa.me` link carries text only, so no URL
parameter can attach media. The Web Share API cannot pick a target either: the
specification forbids the page from learning which share targets exist or which
one was chosen, so "open WhatsApp at this chat" is not expressible. Every option
that removes the contact picker either needs transient storage, a Cloud API
number, or a different app. The owner chose the option with no storage and no new
infrastructure.

## Decision

**The app never touches the proof image.** The picker, the canvas re-encode, the
`PROOF_*` constants, the blob URL, the share sheet, and the proof cards are all
removed. The customer takes a screenshot with their own phone, sends the order
through a plain `wa.me` link, and attaches the screenshot in the WhatsApp chat
that the link opens.

**The payment step gates the next action for five seconds.** After the name step
the drawer shows the QRIS, the amount to transfer, and a disabled button counting
down from five. When the countdown reaches zero the button becomes "Lanjut ke
WhatsApp". The gate runs once per order, does not restart when the customer goes
back a step, is skipped entirely when no QRIS is configured, and stops when the
drawer closes.

**Cash is no longer an option inside checkout.** The message always says the order
was paid by QRIS, and the ticket always says so too. The walk-in path stays on the
home page as a single sentence: eating in, or paying cash, means coming to the
warung and ordering at the counter.

**The confirmation step has one primary action.** A `wa.me` link labelled "Kirim
ke WhatsApp", with the full message pre-filled. Below it, "Salin pesan" and "Lihat
tiket" as plain text links, and the message body folded into a collapsed
`<details>`.

**The step claims no order state.** There is no check badge and no "siap
dikirim" heading, because the app tracks nothing: not the send, not the payment,
not the pickup. The heading is "Lanjut di WhatsApp" and the subcopy says the
warung replies in that chat and the code identifies the order. The only status
the screen asserts is the one the customer can see: the message is composed and
sitting in WhatsApp's composer.

## Consequences

### Positive

- One tap from confirmation to a WhatsApp chat with the warung already open. No
  app picker, no contact search.
- The confirmation step goes from four calls to action to one.
- Roughly 180 lines leave `cart.js`: image decoding, canvas scaling, WebP probing,
  quality stepping, blob lifetime, share capability detection, and the fallback
  copy that explained all of it.
- The flow now works on every browser that can open a link, not only the ones with
  Web Share Level 2.
- The 1024-character caption limit disappears, because the message is plain text
  rather than a caption.
- Removing cash removes a branch from the message builder, the ticket, and the
  checkout copy.

### Negative

- **Delivery of the proof is no longer guaranteed.** The order message always
  arrives; the screenshot arrives only if the customer sends it. The operator may
  have to ask for it.
- The five-second gate is pacing, not verification. A customer can wait it out and
  continue without paying anything.
- The customer has to find the screenshot in their gallery. This is the friction
  the share sheet used to remove.

### Mitigations

- The confirmation step states both facts in one line: the order has not reached
  the warung yet, and the proof goes in that same chat. It deliberately does not
  name the attach control, because the control sits somewhere else on Android,
  iPhone, and WhatsApp Web.
- The order message already says the proof follows in the same chat, so the
  operator knows to expect a second message.
- A customer who never sends the proof is indistinguishable from a cash customer,
  which the operator already handles at the counter.
- `Salin pesan` stays as a text link so a failed `wa.me` launch is still
  recoverable without rewriting the order.

## Alternatives considered

- **Keep the share sheet as the primary path.** Rejected: it keeps two delivery
  mechanisms and therefore keeps the four-button confirmation step.
- **Upload the proof to R2 and let the warung open a link.** Rejected: it
  reintroduces storage for an image that only needs to survive one read.
- **Carry the image as a WhatsApp link preview.** Free, no contact picker, but it
  still needs a hosted object and a scraper-friendly path. Rejected by the owner
  for the same storage reason.
- **Telegram or WhatsApp Cloud API so the Worker sends the order.** Both remove
  every manual step, but one moves the operator to a second app and the other
  needs a Meta app, a spare number, and per-message pricing. Deferred, not
  rejected; see ADR-0006 for the payment-gateway track.
- **Keep cash as an optional branch.** Rejected: a cash customer is at the warung
  and does not need an online order, while the branch costs a message variant and
  gives every customer a reason to skip the proof.
