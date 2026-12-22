# ADR-0003: Manual store status, no automatic schedule

- Status: Accepted; superseded in part by [ADR-0015](0015-auto-hours-and-qr-poster.md) (opt-out auto hours 10.00–17.00 WIB). The rest of this ADR stands.
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §7, `docs/DESIGN.md` §6.1

## Context

The main customer pain point is arriving at a warung that closed suddenly because of a family event, an empty ingredient, or a short break. An automatic weekly schedule would often be wrong, and a wrong “Buka” is worse than no schedule. The operator is non-technical and needs a fast, explicit control.

The app also needs to communicate multi-day closures (“besok tutup”) without pretending to know the future.

## Decision

Use **manual store status with text fields**:

- `is_open` boolean, changed only by the operator.
- `closure_reason` chip: Bahan habis, Istirahat, Acara keluarga, Lainnya.
- `closure_note` optional, max 120 chars; required for Lainnya.
- `reopen_estimate` free text, max 60 chars.
- `info` banner, max 80 chars, shown even when open.
- `updated_at` and `updated_by` on every write.
- No automatic open or close.
- Opening resets all stock to available.
- Closing preserves stock.
- Menu and prices remain visible when closed; checkout is blocked.
- All items sold out shows a banner and blocks checkout, but does not auto-close the warung.
- The customer page re-fetches `/api/v1/menu` on load, on visibility change, and every 60 seconds while visible. Checkout always re-fetches before sending.

## Consequences

### Positive

- Status is honest: it reflects what the operator knows.
- No cron, timezone, holiday, or override logic.
- “Besok tutup” can be announced with the info banner without a scheduling engine.
- The customer can see the closure reason and reopen estimate.
- The operator stays in control.

### Negative

- The operator must remember to open and close.
- Status can be up to 60 seconds stale between refreshes; checkout always re-fetches before sending.
- No automatic “open at 10:00” convenience.
- Opening always resets stock, so a pause cannot preserve stock. This is accepted because the warung does not pause and resume within the same service period; “Istirahat” means the warung is done for that period, and the next opening starts a new stock day.

### Mitigations

- Refresh the customer page every 60 seconds while visible, and on visibility change.
- Show “Diperbarui X lalu” on the customer page.
- Make the status toggle the largest control in `/kelola`.
- Put the info banner field next to the status card.
- Include a daily open/close checklist in `docs/OPERATIONS.md`.

## Alternatives considered

- **Weekly schedule + manual override.** More informative, but lies during sudden closures and adds timezone/holiday logic. Rejected.
- **Three-state enum (open / closed temporarily / closed today).** More explicit, but adds states and UI without changing the core behavior. Rejected.
- **Auto-close when all items are sold out.** Convenient, but surprises the operator and removes control. Rejected.
- **No reset on open.** Safer for stock accuracy, but the operator would have to remember to reset manually. Rejected; opening is a deliberate “new day” action.
