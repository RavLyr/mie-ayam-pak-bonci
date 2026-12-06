# Mie Ayam Bakso Ceker Pak Bonci

Mobile-first ordering page for a small Indonesian noodle stall. Customers check today's status and stock, build a cart, and send a structured order to the stall's WhatsApp. The owner manages open/closed status and ingredient stock from `/kelola`.

Phase 1 has no accounts, no payment gateway, no order database, and no kitchen display. WhatsApp is the order record.

## What it does

- Shows open/closed status, closure reason, reopen estimate, and last update time.
- Keeps the menu and prices visible when closed, but blocks ordering.
- Marks sold-out items and ingredients, including cascading component stock.
- Builds a cart with per-bowl sayur and bakso options plus notes.
- Re-checks status, stock, and limits at checkout before opening WhatsApp.
- Generates a 4-character order code and a readable ticket page.
- Shows a food photo on every menu item; photos are replaceable local files in `public/assets/menu/` referenced by `imageUrl` in `menu.json` (see `docs/OPERATIONS.md` §2.10).
- Shows payment instructions for cash, static QRIS, or manual transfer.
- Refreshes status and stock every 60 seconds while the page is visible.

## Operator dashboard

`/kelola` is protected by a 6-digit PIN:

- First visit sets the PIN.
- Session lasts 7 days in an HttpOnly cookie.
- Open or close the stall; opening resets stock.
- Toggle ingredient and item availability.
- Set a short info banner above the menu.

## Stack

- Cloudflare Workers, D1, and Workers Static Assets.
- Vanilla HTML, CSS, and ES modules. No framework, no bundler, no build step.
- Wrangler for local development and deployment.

## Local development

```bash
npm install
npm run setup
npm run dev
```

Open `http://127.0.0.1:8787`. Then open `/kelola` to set a PIN and open the stall.

`npm run check` runs syntax checks for the Worker, frontend modules, and menu sync script.

## Configuration

Deployment values live in `wrangler.jsonc`:

| Variable | Purpose |
| --- | --- |
| `WA_NUMBER` | Stall WhatsApp number, digits with country code |
| `STALL_ADDRESS` | Pickup address shown to customers |
| `MAPS_URL` | Google Maps link for the pickup address |

Placeholders such as `[WA_NUMBER]` are detected at runtime and the UI degrades gracefully. A real deployment also needs the D1 `database_id`.

## Documentation

- `docs/SPEC.md`: behavior, data model, API, acceptance criteria.
- `docs/DESIGN.md`: visual language, components, copy.
- `docs/OPERATIONS.md`: deploy, menu updates, PIN recovery.
- `docs/adr/`: architecture decisions.
- `AGENTS.md`: repository rules for coding agents.
