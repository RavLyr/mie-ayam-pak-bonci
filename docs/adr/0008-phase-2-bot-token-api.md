# ADR-0008: Phase 2 bot token API, not direct D1 access

- Status: Accepted (Phase 2 design; not implemented in Phase 1)
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §11.4, §16

## Context

Phase 2 introduces a WhatsApp relay: the son receives the mother's voice notes, translates them into commands, and a bot applies status/stock changes. The bot could either connect directly to D1 or go through the Worker API.

Direct D1 access would mean the bot needs Cloudflare credentials, bypasses validation, and creates a second write path with its own conventions. The Worker already owns validation, availability computation, and audit fields.

The bot must not be able to change prices, menu structure, or the PIN. It only needs status and stock writes.

## Decision

Phase 2 adds a **scoped bot API** on the same Worker:

- `POST /api/v1/bot/status` — scope `status:write`.
- `PATCH /api/v1/bot/components/:id` — scope `stock:write`.
- `PATCH /api/v1/bot/items/:id` — scope `stock:write`.
- `POST /api/v1/bot/inbound` — normalized command envelope.
- Bearer token, stored hashed in `settings` (Phase 2a, single token) or a `bot_tokens` table (if multiple tokens/scopes are needed later).
- All bot writes set `updated_by = 'bot'` and `updated_at`.
- The bot never connects directly to D1.
- Phase 2a does not parse free text; the son translates the mother's voice note into a structured command. Aliases are Phase 2b.

## Consequences

### Positive

- One write path with one validation layer.
- The bot cannot touch prices, menu structure, or the PIN.
- Audit fields stay consistent (`admin` vs `bot`).
- Token can be rotated without changing D1 credentials.
- The same availability logic serves the UI and the bot.
- Phase 2b aliases can be added server-side without changing the bot's transport.

### Negative

- The bot depends on the Worker being deployed and reachable.
- A token leak gives status/stock write access (but not menu or PIN).
- The API surface grows; it must be documented and tested.
- Phase 2a still requires a human (the son) to translate voice notes.

### Mitigations

- Scope tokens to `status:write` and `stock:write` only.
- Store only a hash of the token; show the plaintext once at creation.
- Rate-limit bot endpoints.
- Log `updated_by = 'bot'` so the operator can see bot-made changes.
- Keep the inbound command schema small and validated.

## Alternatives considered

- **Direct D1 from the bot.** Fewer moving parts, but bypasses validation, needs Cloudflare credentials, and creates a second write path. Rejected.
- **Cloudflare Access service token.** Strong, but adds Zero Trust setup for a single bot. Rejected for Phase 2a.
- **Public admin API with the PIN.** The bot would hold the human PIN, and a leak would expose the full admin surface. Rejected.
- **No API; the son uses `/kelola` manually.** Works today, but does not scale to voice-note relay and leaves no bot audit trail. This is the Phase 1 status quo, not the Phase 2 design.
