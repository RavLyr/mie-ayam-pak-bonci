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

// Contact details are operator-owned content, stored in settings so they can
// be changed from /kelola without a deploy (ADR-0011). A stored empty string
// is an explicit empty value; a missing row falls back to deployment config.
export async function getContactSettings(db) {
  const { results } = await db
    .prepare(
      `SELECT key, value FROM settings WHERE key IN ('stall_address', 'wa_number')`
    )
    .all();
  const stored = new Map(results.map((row) => [row.key, row.value]));
  return {
    stallAddress: stored.has('stall_address') ? stored.get('stall_address') : null,
    waNumber: stored.has('wa_number') ? stored.get('wa_number') : null
  };
}

export async function saveContactSettings(db, { stallAddress, waNumber }, now) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('stall_address', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(stallAddress, now),
    db
      .prepare(
        `INSERT INTO settings (key, value, updated_at) VALUES ('wa_number', ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .bind(waNumber, now)
  ]);
}

// Public media pointers. Uploads are versioned (`hero-<version>.jpg`), so
// the current path has to be stored instead of reconstructed from a fixed
// key. A missing row means "no upload yet" and the page uses the static
// placeholder in public/assets/.
export async function getMediaSettings(db) {
  const stored = await getSettings(db, ['hero_url', 'qris_url', 'logo_url']);
  return {
    heroUrl: stored.hero_url || null,
    qrisUrl: stored.qris_url || null,
    logoUrl: stored.logo_url || null
  };
}

export async function saveSetting(db, key, value, now) {
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    )
    .bind(key, value, now)
    .run();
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
    components: item.components,
    links: item.links.map((link) => ({
      id: link.id,
      optional: link.optional,
      available: link.available,
      active: link.active
    }))
  };
}

function adminItem(item) {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    price: item.price,
    category: item.category,
    isAddon: item.isAddon,
    imageUrl: item.imageUrl,
    isAvailable: item.isAvailable,
    available: item.available,
    components: item.components,
    links: item.links.map((link) => ({
      id: link.id,
      optional: link.optional,
      available: link.available,
      active: link.active
    })),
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
  const [store, componentRows, rawItems, contact, media, scheduleSettings] =
    await Promise.all([
      getStore(db),
      listActiveComponents(db),
      loadItems(db),
      getContactSettings(db),
      getMediaSettings(db),
      getSettings(db, ['auto_hours', 'auto_hold_date'])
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
    config: getPublicConfig(env, contact, media),
    contact,
    // Auto hours default to on (ADR-0015). `holdDate` is the WIB day whose
    // 10.00 open a manual close is holding; it is informational for /kelola.
    schedule: {
      auto: scheduleSettings.auto_hours !== '0',
      holdDate: scheduleSettings.auto_hold_date || null
    }
  };
}

// Editor state: every item (including hidden ones) and every component
// (including inactive ones), so the /kelola editor can show, hide, add,
// and remove rows. Links are included per item for the link checkboxes.
export async function getEditorState(db, env) {
  const [base, allComponents] = await Promise.all([
    getAdminState(db, env),
    listAllComponents(db)
  ]);

  const components = allComponents.map((row) => ({
    id: row.id,
    name: row.name,
    isAvailable: row.is_available === 1,
    isActive: row.is_active === 1,
    sortOrder: row.sort_order
  }));

  // Hidden items (is_active = 0) are excluded from loadItems; fetch them
  // directly so the editor can un-hide or delete them.
  const { results: hiddenRows } = await db.prepare(
    `SELECT id, name, price, category, is_addon, image_url, sort_order
     FROM menu_items WHERE is_active = 0 ORDER BY sort_order, name`
  ).all();
  const { results: linkRows } = await db.prepare(
    `SELECT menu_item_id, component_id, is_optional
     FROM menu_item_components ORDER BY menu_item_id, component_id`
  ).all();

  const linksByItem = new Map();
  for (const row of linkRows) {
    if (!linksByItem.has(row.menu_item_id)) linksByItem.set(row.menu_item_id, []);
    linksByItem.get(row.menu_item_id).push({
      id: row.component_id,
      optional: row.is_optional === 1
    });
  }

  const items = [
    ...base.items.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      price: item.price,
      category: item.category,
      isAddon: item.isAddon,
      imageUrl: item.imageUrl,
      isActive: true,
      isAvailable: item.isAvailable,
      available: item.available,
      components: item.components,
      links: item.links.map((link) => ({
        id: link.id,
        optional: link.optional,
        available: link.available,
        active: link.active
      })),
      updatedAt: item.updatedAt,
      updatedBy: item.updatedBy
    })),
    ...hiddenRows.map((row) => ({
      id: row.id,
      name: row.name,
      description: '',
      price: row.price,
      category: row.category,
      isAddon: row.is_addon === 1,
      imageUrl: row.image_url || null,
      isActive: false,
      isAvailable: true,
      available: false,
      components: [],
      links: linksByItem.get(row.id) || [],
      updatedAt: null,
      updatedBy: null
    }))
  ];

  return { ...base, components, items };
}

// `by` is the actor written to updated_by. The operator is 'admin'; the
// cron job that opens and closes on a schedule is 'schedule' (ADR-0015).
export async function openStore(db, now, by = 'admin') {
  await db.batch([
    db.prepare(
      `UPDATE store_status
       SET is_open = 1, closure_reason = NULL, closure_note = NULL, reopen_estimate = NULL,
           updated_at = ?, updated_by = ?
       WHERE id = 1`
    ).bind(now, by),
    db.prepare(
      `UPDATE components
       SET is_available = 1, updated_at = ?, updated_by = ?
       WHERE is_active = 1`
    ).bind(now, by),
    db.prepare(
      `UPDATE menu_items
       SET is_available = 1, updated_at = ?, updated_by = ?
       WHERE is_active = 1`
    ).bind(now, by)
  ]);
}

export async function closeStore(db, fields, now, by = 'admin') {
  await db.prepare(
    `UPDATE store_status
     SET is_open = 0, closure_reason = ?, closure_note = ?, reopen_estimate = ?,
         updated_at = ?, updated_by = ?
     WHERE id = 1`
  )
    .bind(fields.reason, fields.note ?? null, fields.reopenEstimate ?? null, now, by)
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

// --- Menu editor (ADR-0010) -------------------------------------------------
// D1 is the runtime source of truth for item content. Component links and
// definitions stay code-owned (menu.json + sync); the editor only touches
// content fields, the active flag, and item add/remove.

const CATEGORIES = new Set(['menu', 'tambahan', 'minuman']);

export function validateItemContent(body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 1 || name.length > 60) {
    return { error: 'Nama menu harus 1 sampai 60 karakter.' };
  }
  const description =
    typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length > 160) {
    return { error: 'Keterangan menu maksimal 160 karakter.' };
  }
  const price = body.price;
  if (!Number.isInteger(price) || price < 0 || price > 1000000) {
    return { error: 'Harga harus angka rupiah yang wajar.' };
  }
  if (!CATEGORIES.has(body.category)) {
    return { error: 'Golongan menu tidak dikenal.' };
  }
  const imageUrl =
    typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  if (
    imageUrl &&
    !/^\/media\/menu\/[a-z0-9-]+(-\d+)?\.(jpg|jpeg|png|webp)$/.test(imageUrl)
  ) {
    return { error: 'Alamat gambar menu tidak valid.' };
  }
  return {
    value: {
      name,
      description,
      price,
      category: body.category,
      imageUrl: imageUrl || null
    }
  };
}

async function touchStore(db, now) {
  await db.prepare(
    `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
  ).bind(now).run();
}

export async function createItem(db, id, isAddon, value, now) {
  const existing = await db.prepare('SELECT id FROM menu_items WHERE id = ?')
    .bind(id).first();
  if (existing) return 'exists';

  await db.batch([
    db.prepare(
      `INSERT INTO menu_items
         (id, name, description, price, category, is_addon, image_url,
          is_available, is_active, sort_order, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, 0, ?, 'admin')`
    ).bind(id, value.name, value.description, value.price, value.category,
      isAddon ? 1 : 0, value.imageUrl, now),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return 'ok';
}

export async function updateItem(db, id, value, now) {
  const result = await db.batch([
    db.prepare(
      `UPDATE menu_items
       SET name = ?, description = ?, price = ?, category = ?, image_url = ?,
           updated_at = ?, updated_by = 'admin'
       WHERE id = ?`
    ).bind(value.name, value.description, value.price, value.category,
      value.imageUrl, now, id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return result[0]?.meta?.changes ? 'ok' : 'not_found';
}

export async function setItemActive(db, id, active, now) {
  const result = await db.batch([
    db.prepare(
      `UPDATE menu_items
       SET is_active = ?, updated_at = ?, updated_by = 'admin' WHERE id = ?`
    ).bind(active ? 1 : 0, now, id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return result[0]?.meta?.changes ? 'ok' : 'not_found';
}

export async function removeItem(db, id, now) {
  // Hard-delete the row AND its component links, so a later menu sync
  // cannot resurrect content the operator removed in the dashboard.
  await db.batch([
    db.prepare('DELETE FROM menu_item_components WHERE menu_item_id = ?').bind(id),
    db.prepare('DELETE FROM menu_items WHERE id = ?').bind(id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return 'ok';
}

export async function setItemImageUrl(db, id, imageUrl, now) {
  const result = await db.batch([
    db.prepare(
      `UPDATE menu_items
       SET image_url = ?, updated_at = ?, updated_by = 'admin' WHERE id = ?`
    ).bind(imageUrl, now, id),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return result[0]?.meta?.changes ? 'ok' : 'not_found';
}

export async function getItemRow(db, id) {
  return db.prepare(
    `SELECT id, name, price, category, is_addon, image_url, is_active
     FROM menu_items WHERE id = ?`
  ).bind(id).first();
}

export async function listAllComponents(db) {
  const { results } = await db.prepare(
    `SELECT id, name, is_available, is_active, sort_order, updated_at, updated_by
     FROM components ORDER BY sort_order, name`
  ).all();
  return results;
}

export async function createComponent(db, id, name, sortOrder, now) {
  const existing = await db.prepare('SELECT id FROM components WHERE id = ?')
    .bind(id).first();
  if (existing) return 'exists';
  await db.batch([
    db.prepare(
      `INSERT INTO components
         (id, name, is_available, is_active, sort_order, updated_at, updated_by)
       VALUES (?, ?, 1, 1, ?, ?, 'admin')`
    ).bind(id, name, sortOrder, now),
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  ]);
  return 'ok';
}

// Replace an item's component links entirely: the editor form is the
// source of truth for the row it saves. `links` is [{ id, optional }].
export async function setItemLinks(db, itemId, links, now) {
  const stmts = [
    db.prepare('DELETE FROM menu_item_components WHERE menu_item_id = ?')
      .bind(itemId)
  ];
  for (const link of links) {
    stmts.push(
      db.prepare(
        `INSERT INTO menu_item_components (menu_item_id, component_id, is_optional)
         VALUES (?, ?, ?)`
      ).bind(itemId, link.id, link.optional ? 1 : 0)
    );
  }
  stmts.push(
    db.prepare(
      `UPDATE store_status SET updated_at = ?, updated_by = 'admin' WHERE id = 1`
    ).bind(now)
  );
  await db.batch(stmts);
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
