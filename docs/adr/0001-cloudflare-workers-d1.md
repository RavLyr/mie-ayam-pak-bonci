# ADR-0001: Cloudflare Workers + D1 as the single runtime

- Status: Accepted
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §14, `docs/OPERATIONS.md`

## Context

The app is a small menu, cart, and store-status site for one warung. Traffic is low and bursty around meal times. The owner is not a sysadmin and does not want to maintain a server, TLS certificates, backups, or a database host. The app needs a relational store for menu items, component links, store status, and admin settings, but the data set is tiny (dozens of rows).

The frontend is mobile-first and does not need server-side rendering, a component framework, or a build pipeline. A single deployable unit is preferable.

## Decision

Use **Cloudflare Workers + D1 + Workers Static Assets**:

- One Worker serves `public/` as static assets and handles `/api/v1/*`.
- D1 stores menu items, components, links, store status, settings, and login attempts.
- The frontend is vanilla HTML, CSS, and ES modules. No React/Vue/Svelte, no bundler, no build step.
- Wrangler is the only deployment tool.

## Consequences

### Positive

- One deploy, one runtime, one database binding.
- No server maintenance; TLS, caching, and edge delivery are handled by Cloudflare.
- Free tier is sufficient: Workers static assets are free/unlimited; D1 free tier is 500 MB with 7-day Time Travel.
- Low latency for local customers.
- No framework bundle; fast first load on mobile data.
- D1 is SQLite-compatible, so the schema is portable if the project ever moves.

### Negative

- Vendor lock-in to Cloudflare Workers and D1.
- D1 is not a full relational database host; no interactive transactions, limited concurrency semantics, and SQLite constraints.
- Free Workers have a low CPU budget; heavy crypto or large JSON processing can hit limits.
- Local development uses Miniflare, which is close but not identical to production.
- No built-in background jobs or queues (deliberately out of scope).

### Mitigations

- Keep queries small and indexed; use prepared statements.
- Keep PBKDF2 iterations modest (30,000) because the PIN is low-entropy and rate limiting is the primary defense.
- Avoid CPU-heavy work in the request path.
- Use D1 Time Travel and `wrangler d1 export` for backups.
- Keep the schema portable and documented.

## Alternatives considered

- **Next.js + Vercel + Neon.** Familiar, but three services, cold starts, and a build pipeline for a site with a dozen rows. Rejected as overkill.
- **VPS + SQLite + Node.** Full control, but the owner becomes a sysadmin: TLS, backups, uptime, patching. Rejected.
- **Astro/Remix + Cloudflare.** Better SSR ergonomics, but adds a build step and framework concepts without a need. Rejected.
- **Firebase/Supabase.** Adds another vendor and an auth/product surface that the app deliberately avoids. Rejected.
