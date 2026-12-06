# ADR-0002: Stateless ordering through WhatsApp

- Status: Accepted
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §8, §11

## Context

Customers already order through WhatsApp. The pain is not the lack of an order system; it is slow replies during peak hours and uncertainty about stock. The owner does not want to run a mini order-management system, and the project explicitly excludes customer accounts, order status, reservations, and payment state.

Storing orders would introduce PII, lifecycle states, cancellation rules, and a second source of truth next to the WhatsApp thread. The warung already confirms availability and the final total manually.

## Decision

Use a **stateless WhatsApp handoff**:

- The cart lives in the browser (`localStorage`).
- Checkout re-fetches `/api/v1/menu` and validates status, stock, prices, and limits.
- The order is sent with `https://wa.me/[WA_NUMBER]?text=<encoded message>`.
- A 4-character code is generated client-side and included in the message.
- A customer-facing ticket is stored in `sessionStorage` and shown at `/tiket`.
- No `orders` table, no order status, no reservation, no payment state.
- The WhatsApp thread is the order record.

## Consequences

### Positive

- No PII stored on the server.
- No order lifecycle, cancellation, or refund logic.
- No double-booking or stock reservation complexity.
- The warung keeps the workflow it already knows.
- The app stays small and cheap.
- The customer can copy the message if `wa.me` fails.

### Negative

- No reservation: the first customer to get a WhatsApp confirmation wins.
- No order history or analytics.
- Duplicate orders are possible; the 4-character code helps distinguish them.
- The customer must press Send in WhatsApp; the app cannot confirm delivery.
- The warung must reply manually with the final total.
- A stale cart can contain items that sold out; checkout re-validation is mandatory.

### Mitigations

- Re-fetch and reconcile at checkout.
- Show the message and a copy button even when `wa.me` fails.
- Say explicitly: “Pesanan belum masuk sampai kamu menekan Kirim di WhatsApp.”
- Use a short code and a readable ticket to reduce confusion.

## Alternatives considered

- **`orders` table + status.** A mini-OMS with queue, status, and recap. Much larger scope; rejected.
- **Snapshot log without status.** Stores one row per send for recap, but still adds a table, a page, and PII handling. Rejected.
- **Payment gateway + order state.** Adds fees, webhooks, reconciliation, and failure modes. Rejected (see ADR-0006).
