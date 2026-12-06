// D1 access and availability computation. Availability is always computed
// here, never in the browser.

import { getPublicConfig } from './config.js';

const ITEM_QUERY = `
  SELECT
    i.id AS item_id,
    i.name AS item_name,
    i.description,
    i.price,
    i.category,
    i.is_addon,
    i.image_url AS item_image_url,
    i.is_available AS item_available,
    i.sort_order AS item_sort_order,
    i.updated_at AS item_updated_at,
    i.updated_by AS item_updated_by,
    l.component_id,
    l.is_optional,
    c.name AS component_name,
    c.is_available AS component_available,
    c.is_active AS component_active,
    c.sort_order AS component_sort_order
  FROM menu_items i
  LEFT JOIN menu_item_components l ON l.menu_item_id = i.id
  LEFT JOIN components c ON c.id = l.component_id
  WHERE i.is_active = 1
  ORDER BY i.sort_order, i.name, c.sort_order, c.name
`;

export function mapStore(row) {
  if (!row) {
    return {
      isOpen: false,
      closureReason: null,
      closureNote: null,
      reopenEstimate: null,
      info: null,
      updatedAt: null,
      updatedBy: 'system'
    };
  }
  return {
    isOpen: row.is_open === 1,
    closureReason: row.closure_reason ?? null,
    closureNote: row.closure_note ?? null,
    reopenEstimate: row.reopen_estimate ?? null,
    info: row.info ?? null,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by
  };
}

export async function getStore(db) {
  const row = await db.prepare(
    `SELECT is_open, closure_reason, closure_note, reopen_estimate, info, updated_at, updated_by
     FROM store_status WHERE id = 1`
  ).first();
  return mapStore(row);
}

export async function listActiveComponents(db) {
  const { results } = await db.prepare(
    `SELECT id, name, is_available, is_active, sort_order, updated_at, updated_by
     FROM components WHERE is_active = 1
     ORDER BY sort_order, name`
  ).all();
  return results;
}

async function loadItems(db) {
  const { results } = await db.prepare(ITEM_QUERY).all();
  const items = new Map();

  for (const row of results) {
    let item = items.get(row.item_id);
    if (!item) {
      item = {
        id: row.item_id,
        name: row.item_name,
        description: row.description,
        price: row.price,
        category: row.category,
        isAddon: row.is_addon === 1,
        imageUrl: row.item_image_url || null,
        isAvailable: row.item_available === 1,
        sortOrder: row.item_sort_order,
        updatedAt: row.item_updated_at,
        updatedBy: row.item_updated_by,
        links: []
      };
      items.set(row.item_id, item);
    }

    if (row.component_id) {
      item.links.push({
        id: row.component_id,
        name: row.component_name || row.component_id,
        optional: row.is_optional === 1,
        available: row.component_available === 1,
        active: row.component_active === 1
      });
    }
  }

  for (const item of items.values()) {
    const required = item.links.filter((link) => !link.optional);
    item.available =
      item.isAvailable && required.every((link) => link.active && link.available);
    item.components = item.links
      .filter((link) => link.active)
      .map((link) => ({
        id: link.id,
        name: link.name,
        optional: link.optional,
        available: link.available
      }));
  }

  return [...items.values()];
}

export function computeMeta(store, items) {
  // An add-on cannot be ordered on its own, so it does not keep the warung
  // "open for orders" when every real dish is gone.
  const orderable = items.filter((item) => !item.isAddon);
  const anyAvailable = orderable.some((item) => item.available);
  return {
    allSoldOut: orderable.length === 0 || !anyAvailable,
    openForOrders: store.isOpen && anyAvailable
  };
}

function publicItem(item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    category: item.category,
    isAddon: item.isAddon,
    imageUrl: item.imageUrl,
    available: item.available,
    components: item.components
  };
}

function adminItem(item) {
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    category: item.category,
    isAddon: item.isAddon,
    imageUrl: item.imageUrl,
    isAvailable: item.isAvailable,
    available: item.available,
    components: item.components,
    updatedAt: item.updatedAt,
    updatedBy: item.updatedBy
  };
}

export async function getPublicMenu(db) {
  const [store, rawItems] = await Promise.all([getStore(db), loadItems(db)]);
  const items = rawItems.map(publicItem);
  return {
    store,
    items,
    meta: {
      ...computeMeta(store, items),
      serverTime: new Date().toISOString()
    }
  };
}

export async function getAdminState(db, env) {
  const [store, componentRows, rawItems] = await Promise.all([
    getStore(db),
    listActiveComponents(db),
    loadItems(db)
  ]);

  const items = rawItems.map(adminItem);
  const components = componentRows.map((row) => ({
    id: row.id,
    name: row.name,
    isAvailable: row.is_available === 1,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by
  }));

  return {
    store,
    components,
    items,
    meta: computeMeta(store, items),
    config: getPublicConfig(env)
  };
}

export async function openStore(db, now) {
  await db.batch([
    db.prepare(
      `UPDATE store_status
       SET is_open = 1, closure_reason = NULL, closure_note = NULL, reopen_estimate = NULL,
           updated_at = ?, updated_by = 'admin'
       WHERE id = 1`
    ).bind(now),
    db.prepare(
      `UPDATE components
       SET is_available = 1, updated_at = ?, updated_by = 'admin'
       WHERE is_active = 1`
    ).bind(now),
    db.prepare(
      `UPDATE menu_items
       SET is_available = 1, updated_at = ?, updated_by = 'admin'
       WHERE is_active = 1`
    ).bind(now)
  ]);
}

export async function closeStore(db, fields, now) {
  await db.prepare(
    `UPDATE store_status
     SET is_open = 0, closure_reason = ?, closure_note = ?, reopen_estimate = ?,
         updated_at = ?, updated_by = 'admin'
     WHERE id = 1`
  )
    .bind(fields.reason, fields.note ?? null, fields.reopenEstimate ?? null, now)
    .run();
}

export async function updateInfo(db, info, now) {
  await db.prepare(
    `UPDATE store_status
     SET info = ?, updated_at = ?, updated_by = 'admin'
     WHERE id = 1`
  )
    .bind(info, now)
    .run();
}

export async function setComponentAvailable(db, id, available, now) {
  const row = await db.prepare(
    'SELECT id FROM components WHERE id = ? AND is_active = 1'
  )
    .bind(id)
    .first();
  if (!row) return false;

  await db.batch([
    db.prepare(
      `UPDATE components
       SET is_available = ?, updated_at = ?, updated_by = 'admin'
       WHERE id = ?`
    ).bind(available ? 1 : 0, now, id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return true;
}

export async function setItemAvailable(db, id, available, now) {
  const item = await db.prepare(
    'SELECT id FROM menu_items WHERE id = ? AND is_active = 1'
  )
    .bind(id)
    .first();
  if (!item) return 'not_found';

  const required = await db.prepare(
    `SELECT COUNT(*) AS total
     FROM menu_item_components
     WHERE menu_item_id = ? AND is_optional = 0`
  )
    .bind(id)
    .first();
  if (required && required.total > 0) return 'has_components';

  await db.batch([
    db.prepare(
      `UPDATE menu_items
       SET is_available = ?, updated_at = ?, updated_by = 'admin'
       WHERE id = ?`
    ).bind(available ? 1 : 0, now, id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return 'ok';
}

export async function getSettings(db, keys) {
  if (keys.length === 0) return {};
  const placeholders = keys.map(() => '?').join(', ');
  const { results } = await db.prepare(
    `SELECT key, value FROM settings WHERE key IN (${placeholders})`
  )
    .bind(...keys)
    .all();
  return Object.fromEntries(results.map((row) => [row.key, row.value]));
}
