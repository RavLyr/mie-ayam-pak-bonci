# ADR-0005: Dine-in stays walk-in only

- Status: Accepted. Superseded in part by ADR-0013 (pickup only; the courier type is gone).
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §3, §8.3, §8.8

## Context

The warung serves customers at the stall and through WhatsApp orders. A dine-in checkout would need a table number, a seating state, a “pesan di meja” flow, and a way to hand food to the right table. The warung has no table numbering and the operator already knows who is sitting where.

The customer-facing problem the app solves is remote ordering: “is it open, is my item available, what is the estimate”. Dine-in customers can already see the menu and stock on their phone, then order at the counter.

## Decision

**Dine-in is walk-in only.** Online checkout supports exactly two types:

- **Ambil sendiri** — pickup at the warung.
- **Kurir instan** — the customer books GoSend/GrabExpress/Maxim themselves.

There is no dine-in option, no table number field, and no dine-in cart flow. The customer page can still be used at the warung to check stock and prices before ordering at the counter.

## Consequences

### Positive

- No table state, no seating map, no “order at table” lifecycle.
- No ambiguity about whether an order is eat-in or takeaway in the WhatsApp message.
- Checkout stays short: name, type, note.
- The operator never has to match a digital order to a physical table.

### Negative

- A customer sitting at the warung cannot send a structured order from the app; they order verbally.
- The app cannot show “dine-in only” promos or table service.
- Some customers may expect a dine-in option and need the copy to explain it.

### Mitigations

- The checkout type cards describe pickup and courier clearly.
- The “Cara pesan” section says walk-in customers order at the warung.
- The WhatsApp message type line is explicit: “Ambil sendiri” or “Kurir instan”.

## Alternatives considered

- **Dine-in with table number.** Adds a field, a state, and a failure mode (wrong table). Rejected.
- **Dine-in with “nama meja” free text.** Cheaper than a table map, but still requires the operator to track seating and invites mistakes. Rejected.
- **QR per table.** Requires printing and maintaining table codes, plus a table-aware order flow. Rejected as out of scope.
