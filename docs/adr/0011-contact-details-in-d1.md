# ADR-0011: Contact details are operator-editable in D1

- **Status:** Accepted
- **Date:** 2026-12-07
- **Supersedes:** none
- **Related:** ADR-0010 (menu editor), `docs/SPEC.md` §10.1 and §11

## Context

`STALL_ADDRESS`, `WA_NUMBER`, and `MAPS_URL` shipped as `wrangler.jsonc` vars. That is the right place for deploy-time facts, but the address and the WhatsApp number are content the owner changes: the warung moves, the number changes, a typo needs fixing. Until now every change required editing the repo, committing, and waiting for a build — work the owner cannot do from a phone.

The first real change request was exactly this: the address in the footer was wrong and the WA number was still a placeholder, so the customer-facing WhatsApp links did nothing.

## Decision

Store the pickup address and WhatsApp number in the existing D1 `settings` table, keyed `stall_address` and `wa_number`, and edit them from `/kelola` → **Kontak warung** via `PATCH /api/v1/admin/store/contact`.

Resolution order in `getPublicConfig(env, overrides)`:

1. Only `stall_address` / `wa_number` are overridable.
2. A missing `settings` row means “never edited”, so the deployment config value is used.
3. A stored empty string is an explicit empty value. The public config reports it unconfigured instead of falling back, so clearing a field actually clears it.
4. `STALL_NAME` and `MAPS_URL` stay deployment config. They are structural (name is the brand; maps is a URL we verify) and change rarely.

Validation:

- Address: trimmed, whitespace collapsed to single spaces, max 160 chars.
- Number: accepts `08…`, `62…`, `+62 …`, or `8…`, strips non-digits, and stores `62…`. Anything that does not normalize to `62` + 8–13 digits is rejected with `400 invalid_wa` before it can break a `wa.me` link.
- Both fields are written in one D1 batch so the form never leaves a half-saved state.
- Admin state returns a `contact` object with the raw stored values (`null` when never saved) so the form prefill is unambiguous.

## Consequences

**Good**

- The owner fixes address and number from a phone; no deploy, no git, no menu sync.
- Public menu, footer, order message, ticket, and `/bayar` all read the same config, so there is one place to fix a wrong number.
- `wrangler.jsonc` stays a valid fallback for a fresh environment.
- No new table and no migration: `settings` already exists.

**Trade-offs**

- Two sources for the same value. The precedence is explicit and documented, but a stale `wrangler.jsonc` address is invisible once the operator saves one in D1. The admin state's `contact` field is the truth after first save.
- Contact writes are not audit-logged beyond `settings.updated_at`. Acceptable: the settings table has no PII, only the warung's own address and number.
- `MAPS_URL` is still deploy-only, so a moved warung needs a repo change for the map link even though the address is editable. Deliberate: the map URL is a long-lived verified link, and a wrong one is worse than a missing one.

## Rejected alternatives

- **Keep everything in `wrangler.jsonc`.** Rejected: requires a laptop and a deploy to fix a typo.
- **Add a `warung_profile` table.** Rejected: one row of two strings does not justify a table when `settings` already exists.
- **Let the operator edit `MAPS_URL` too.** Deferred: it accepts only `https://` and goes into a `target=_blank` link. Nice to have later; not needed for the immediate problem.
- **Store the number exactly as typed.** Rejected: `wa.me` needs digits, and accepting any format without normalizing means broken links from user input.
