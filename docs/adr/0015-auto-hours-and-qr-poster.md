# ADR-0015: Auto hours (opt-out) and the A4 QR poster

- Status: Accepted
- Date: 2026-12-18
- Deciders: Owner
- Related: `docs/SPEC.md` §7, §9, §10, §11; `docs/DESIGN.md` §6.2, §6.6; supersedes ADR-0003 in part

## Context

ADR-0003 made store status manual only and rejected any schedule: a wrong
“Buka” is worse than no schedule. In daily use the opposite failure showed up.
The operator sometimes forgets to open in the morning or close at 17.00, so the
status can be stale on both ends: closed after 10.00 with customers waiting, or
open at night with nobody at the stall. The owner asked for automatic open at
10.00 and close at 17.00 WIB with manual control preserved, plus an A4 QR
poster for the stall that points customers to the order site. Constraints stay
Phase 1: one Worker, D1, no secrets in client code, no new paid service. The
warung keeps WIB (UTC+7, no daylight saving).

## Decision

**Auto hours are two Cloudflare cron triggers, on by default.** `wrangler.jsonc`
declares `0 3 * * *` UTC (10.00 WIB, open) and `0 10 * * *` UTC (17.00 WIB,
close). The Worker `scheduled` handler calls `runSchedule` and logs `schedule`
or `schedule_error`. A missing `settings.auto_hours` means on; `'0'` turns both
triggers into no-ops.

**Scheduled writes use their own actor.** The 10.00 open runs the manual open
writes — clears the closure fields, resets every active component and active
item to available — with `updated_by = 'schedule'`. The 17.00 close runs the
manual close with `closure_reason = 'Sudah lewat jam buka'`, `closure_note =
null`, and `reopen_estimate = 'Besok, 10.00'`, preserving stock. `/kelola`
renders `schedule` as “jadwal” so the operator sees the cron acted.

**Manual control always wins, with one hold rule.** Any manual open or close
stands regardless of the clock. A manual close before 10.00 WIB sets
`settings.auto_hold_date` to that WIB date; the 10.00 open for that date is
skipped and cleared. A manual close at or after 10.00 WIB sets no hold. A
manual open, or turning auto back on, clears any hold; a hold whose date is not
today is stale and cleared on the next cron run.

**The toggle is a row in the `/kelola` status card.** `PATCH
/api/v1/admin/store/schedule` accepts `{ auto: boolean }` (400 `invalid_auto`
otherwise) and returns admin state, which gains `schedule: { auto, holdDate }`.
The row reads “Jam otomatis 10.00–17.00”, offers “Matikan jam otomatis” /
“Nyalakan jam otomatis” at ≥ 56 px, and shows one note: off, held today, or
the default line. No confirmation dialog; the toggle is reversible and a toast
confirms the change.

**The poster is a static A4 page plus a static QR.** `public/poster.html` is a
standalone print page (210 × 297 mm, `noindex`, not linked from customer
pages), styled by `public/assets/poster.css`, with `public/assets/poster.js`
for the print button. `public/assets/qr-pesan.svg` encodes the production home
URL. The page prints with `@page { size: A4 portrait; margin: 0 }` and hides
the toolbar in print. Its hours are printed copy, not data from D1.

## Consequences

### Positive

- The warung opens and closes on time even when nobody touches a phone.
- After 17.00 customers see “Tutup · Sudah lewat jam buka” and “Buka lagi:
  Besok, 10.00” instead of a stale open status; manual overrides stay instant,
  and a morning manual close is not undone at 10.00.
- The schedule ships with the existing Worker deploy: no token, no external
  job, no new binding, `preview_urls: false` unaffected.
- `updated_by = 'schedule'` keeps scheduled writes distinguishable from `admin`
  writes in `/kelola`.
- The poster is static HTML/CSS: same output from any browser, committed SVG QR.

### Negative

- Two cron invocations per day run the Worker's scheduled handler.
- The printed hours (“Buka 10.00–17.00”) are static; turning auto hours off or
  changing hours means editing and reprinting the poster.
- A manual close at 09.59 holds that day's open; `/kelola` names the state and a
  manual open clears it.
- Time zones are fixed arithmetic: the boundaries assume WIB (UTC+7) with no
  DST. Another time zone means editing `src/schedule.js` and `wrangler.jsonc`.
- The QR target is baked into the SVG; a domain change regenerates the QR and
  reprints the poster.

### Mitigations

The status row states the mode and the next action in plain Indonesian; the
operator can always open or close manually. Worker logs record `schedule` or
`schedule_error`; `docs/OPERATIONS.md` documents the UTC/WIB conversion, the
`wrangler dev --test-scheduled` check, and the QR regeneration command.

## Alternatives considered

- **Client-side timer in the customer page.** Rejected: it changes only what a
  visitor sees, fires no write when nobody visits, and cannot reset stock.
- **GitHub Actions cron calling an admin API.** Rejected: adds a token, secret,
  and external dependency; Cloudflare cron is built into the Worker deploy.
- **Check the schedule lazily on each request.** Rejected: status would change
  only on the first visit after a boundary, depends on visitor traffic, and
  smears writes across GETs.
- **Fixed weekly schedule or holiday calendar.** Rejected in ADR-0003; still
  wrong for sudden closures. The toggle plus manual override covers exceptions.
