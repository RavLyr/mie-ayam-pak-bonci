# ADR-0004: Component-level stock, not item-level toggles

- Status: Accepted
- Date: 2026-12-05
- Deciders: Owner
- Related: `docs/SPEC.md` §6, `docs/DESIGN.md` §5.6

## Context

The menu has four mie plus add-ons. Ceker and bakso are shared across multiple items:

- Ceker affects Mie Ayam Ceker, Mie Ayam Bakso Ceker, and the standalone Ceker portion.
- Bakso affects Mie Ayam Bakso, Mie Ayam Bakso Ceker, and the Bakso add-on.
- Mie and ayam affect all four mie.

If stock were tracked per item, the operator would have to toggle three items when ceker runs out. During rush hour, one will be missed. The customer then sees an item as available and sends an order that cannot be fulfilled.

The project explicitly excludes integer stock counts and reservations. The needed granularity is boolean: a component is available or not.

## Decision

Use **component-level boolean stock**:

- `components`: mie, ayam, bakso, ceker, pangsit, sayur.
- `menu_items`: the four mie, ceker, pangsit, bakso add-on, kerupuk, drinks.
- `menu_item_components`: item ↔ component links with `is_optional`.
- An item is sellable when `is_active = 1`, `is_available = 1`, and every required component is available.
- Optional components do not block an item. Sayur is optional for all mie.
- Bakso is an add-on attached to a bowl; ceker, pangsit, and kerupuk are standalone lines.
- The operator toggles components, not each affected item.
- `menu_items.is_available` remains for items without components (kerupuk, drinks) and for manual overrides.

## Consequences

### Positive

- One tap cascades correctly to every affected item and add-on.
- The customer sees accurate availability without the operator remembering item combinations.
- The schema is small: 6 components, 12 items, 15 links.
- Phase 2 aliases can map to components, not just item names.
- No integer counts or reservation logic.

### Negative

- The operator must understand “bahan” vs “menu”. The UI must explain the impact.
- An item cannot be partially available (e.g., “only 2 bowls left”).
- A component toggle can hide more items than the operator expects; the impact text and undo toast are required.
- Sayur is optional, so its toggle does not hide mie; the UI must communicate that.

### Mitigations

- Show impact text under every component row: “Ceker habis → Mie Ayam Ceker, Mie Ayam Bakso Ceker, Ceker ikut habis.”
- Show a toast with an “Urungkan” action after each toggle.
- Provide a read-only “Lihat status semua menu” list with reasons.
- Keep the component list short and use plain labels.

## Alternatives considered

- **Flat item toggles.** Simpler schema, but the operator must toggle multiple items and will miss one. Rejected.
- **Item tags / JSON array.** Fewer tables, but cascading and Phase 2 aliases are harder, and integrity is weaker. Rejected.
- **Build-your-own.** The customer composes a bowl from ingredients. Flexible, but the menu is fixed and the cart/price/validation become much more complex. Rejected.
- **Integer stock.** More precise, but requires counting, decrementing, reservations, and reconciliation. Explicitly out of scope. Rejected.
