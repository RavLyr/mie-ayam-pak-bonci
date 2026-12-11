# ADR-0006: No payment gateway; cash, static QRIS, manual transfer

- Status: Accepted. Superseded in part by ADR-0013 (QRIS proof is shared with the order and never stored).
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §8.7, `docs/DESIGN.md` §6.4

## Context

Order values are small (Rp11.000–Rp40.000 typical). A payment gateway would add transaction fees, onboarding, webhook handling, reconciliation, refunds, and a payment state machine. The warung already accepts cash and has a static QRIS image from its bank/e-wallet. Courier orders need payment before the customer books the driver, but that can be handled with a transfer and a screenshot in WhatsApp.

The project explicitly excludes payment state, webhooks, and reconciliation.

## Decision

Payment is **manual**:

- **Cash** at the warung for pickup.
- **Static QRIS** shown at `/bayar`.
- **Manual transfer** with account details sent in WhatsApp.
- The customer pays the **final total confirmed by the warung**, not the estimated total.
- Courier orders are **prepaid** by transfer/QRIS before the customer books the courier; proof is sent in WhatsApp.
- No payment gateway, no webhook, no payment status, no amount stored server-side.
- `/bayar` is a static instructions page; it does not process or verify payment.

## Consequences

### Positive

- No gateway fees, onboarding, or contracts.
- No webhook endpoint, signature verification, or retry logic.
- No payment state to reconcile against orders (there are no orders).
- Works with the warung's existing QRIS and bank account.
- The operator confirms payment the same way she does today: by looking at WhatsApp.

### Negative

- Payment confirmation is manual and depends on the operator checking WhatsApp.
- No automatic proof of payment; a customer could claim to have paid.
- Courier orders can stall if the customer does not send proof.
- Refunds and disputes are handled manually, outside the app.

### Mitigations

- The WhatsApp message states the payment timing explicitly.
- The courier flow says: pay, send proof, wait for confirmation, then book the courier.
- `/bayar` tells the customer to send the screenshot to WhatsApp.
- The final total is always confirmed by the warung before payment.

## Alternatives considered

- **Midtrans/Xendit QRIS.** Real payment state, but fees, onboarding, webhook handling, and reconciliation. Rejected.
- **Static QRIS with amount pre-filled.** Some QRIS generators support a nominal, but the amount must match the final total, which is confirmed manually. Rejected for Phase 1.
- **Cash on delivery for couriers.** The customer could refuse the order or the driver could be sent before payment. Rejected; couriers are prepaid.
- **Payment state table without a gateway.** Adds reconciliation work without automatic verification. Rejected.
