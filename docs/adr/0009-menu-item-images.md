# ADR-0009 — Menu item preview images

Status: accepted. Date: 2026-12-06.

## Context

Menu cards were text-only. Customers asked for a food preview on every item so they can recognize a bowl before adding it to the cart. The project rules say menu content (names, prices, categories, component links) comes from `menu.json`, is synced into D1, and is served by `/api/v1/menu`; nothing about the menu may be hardcoded in the frontend. The design previously avoided photography entirely ("no stock photos", illustrated bowl only).

## Decision

- Each menu item may declare `imageUrl` in `menu.json`. It is an optional `menu_items.image_url` column (migration `0002`), synced by `menu-sync`, and returned by the public and admin menu payloads.
- `imageUrl` must be a local static-asset path matching `/assets/menu/<kebab-id>.(jpg|jpeg|png|webp)`. The image files live in `public/assets/menu/`, named by item id, so the owner replaces a photo by dropping a new file at the same path, or by pointing `imageUrl` at a new file and running the normal menu sync.
- The frontend renders the image only when `imageUrl` is present. A missing or broken file falls back to the illustrated bowl inside the same thumbnail frame; items without `imageUrl` render as text-only cards. Availabilities, prices, and ordering are unaffected.
- Layout: on mobile and tablet the photo is a left thumbnail (100 px, 124 px from 640 px; 136 px for mie from 900 px) with the name, description, option badge, price, and add button to its right. From 900 px the Tambahan and Minuman groups switch to a top photo (4/3) because their four-column cards are too narrow for a side thumbnail.
- Current photos are temporary placeholders taken from the internet on 2026-12-06: real Pak Bonci photos from its FoodMo listing gallery (hero gerobak, Mie Ayam Bakso, Ceker, Es Teh), Wikimedia Commons photos under CC BY-SA (credited in `docs/OPERATIONS.md`), and three other web photos whose rights were not verified. All of them must be replaced with the warung's own photos before a production launch.

## Alternatives rejected

- **Frontend id-to-path mapping**: simpler, but hardcodes menu knowledge in the client and breaks the "menu.json is the source of truth" rule.
- **Remote/hotlinked URLs**: the CSP serves images from `'self'` only, hotlinks break when hosts move or block embedding, and page weight/routing cannot be controlled.
- **Editor in `/kelola`**: Phase 1 deliberately has no menu editor; image changes follow the existing `menu.json` + sync flow for names and prices.

## Consequences

- Adding or changing a photo is a deploy-time action by the son, like a price change.
- A missing file degrades to the bowl illustration instead of a broken-image icon.
- Placeholder photos must not be mistaken for licensed assets; the OPERATIONS credits list records where each current photo came from.
