#!/usr/bin/env node
// Validates menu.json against menu.schema.json, then syncs it into D1.
// menu.json owns menu structure (components, links, add-on flags, order).
// Content that the /kelola editor owns (name, description, price,
// category, imageUrl) is seeded from here on first insert and preserved
// on later syncs (ADR-0010). D1 owns availability and status.

import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

const ROOT = process.cwd();
const MENU_PATH = path.join(ROOT, 'menu.json');
const SCHEMA_PATH = path.join(ROOT, 'scripts', 'menu.schema.json');
const TMP_DIR = '/tmp/opencode';
const DB_NAME = 'noodle-store';

const mode = process.argv.includes('--remote') ? 'remote' : 'local';
if (process.argv.includes('--remote') && process.argv.includes('--local')) {
  fail('Pilih salah satu: --local atau --remote.');
}

function fail(message) {
  console.error(`menu-sync: ${message}`);
  process.exit(1);
}

// --- Minimal JSON Schema validator (the subset used by menu.schema.json) ---

function typeOf(value) {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  if (Number.isInteger(value)) return 'integer';
  return typeof value;
}

function validate(value, schema, at = '$') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return errors;

  if (schema.type) {
    const actual = typeOf(value);
    const expected = schema.type;
    const ok =
      actual === expected ||
      (expected === 'number' && actual === 'integer');
    if (!ok) {
      errors.push(`${at}: harus ${expected}, bukan ${actual}`);
      return errors;
    }
  }

  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${at}: nilai harus salah satu dari ${schema.enum.join(', ')}`);
  }

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${at}: minimal ${schema.minLength} karakter`);
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push(`${at}: maksimal ${schema.maxLength} karakter`);
    }
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${at}: format tidak sesuai (${schema.pattern})`);
    }
  }

  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push(`${at}: minimal ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push(`${at}: maksimal ${schema.maximum}`);
    }
  }

  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push(`${at}: minimal ${schema.minItems} item`);
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push(`${at}: maksimal ${schema.maxItems} item`);
    }
    if (schema.items) {
      value.forEach((entry, index) => {
        errors.push(...validate(entry, schema.items, `${at}[${index}]`));
      });
    }
  }

  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push(`${at}: wajib punya "${key}"`);
    }
    if (schema.properties) {
      for (const [key, child] of Object.entries(schema.properties)) {
        if (key in value) errors.push(...validate(value[key], child, `${at}.${key}`));
      }
    }
    if (schema.additionalProperties === false) {
      const allowed = new Set(Object.keys(schema.properties ?? {}));
      for (const key of Object.keys(value)) {
        if (!allowed.has(key)) errors.push(`${at}: properti tidak dikenal "${key}"`);
      }
    }
  }

  return errors;
}

// --- Semantic checks beyond JSON Schema ---

function checkMenu(menu) {
  const errors = [];
  const componentIds = new Set();
  for (const component of menu.components) {
    if (componentIds.has(component.id)) errors.push(`komponen ganda: ${component.id}`);
    componentIds.add(component.id);
  }

  const itemIds = new Set();
  const linkPairs = new Set();
  for (const item of menu.items) {
    if (itemIds.has(item.id)) errors.push(`item ganda: ${item.id}`);
    itemIds.add(item.id);

    if (item.isAddon && item.id !== 'bakso') {
      errors.push(`isAddon hanya untuk bakso, bukan ${item.id}`);
    }
    if (item.id === 'bakso' && !item.isAddon) {
      errors.push('item bakso harus isAddon: true');
    }

    for (const link of item.components) {
      if (!componentIds.has(link.id)) {
        errors.push(`${item.id}: komponen tidak dikenal "${link.id}"`);
      }
      if (link.optional && link.id !== 'sayur') {
        errors.push(`${item.id}: hanya sayur yang boleh opsional`);
      }
      const pair = `${item.id}|${link.id}`;
      if (linkPairs.has(pair)) errors.push(`${item.id}: link ganda ke ${link.id}`);
      linkPairs.add(pair);
    }
  }

  return errors;
}

// --- SQL generation ---

const q = (value) => `'${String(value).replaceAll("'", "''")}'`;
const now = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

function buildSql(menu) {
  const componentIds = menu.components.map((component) => component.id);
  const itemIds = menu.items.map((item) => item.id);
  const lines = [];

  lines.push('-- Generated from menu.json. Do not edit by hand.');
  lines.push('PRAGMA foreign_keys = ON;');

  lines.push('UPDATE components SET is_active = 0 WHERE id NOT IN (' + componentIds.map(q).join(', ') + ');');
  for (const component of menu.components) {
    lines.push(
      `INSERT INTO components (id, name, is_available, is_active, sort_order, updated_at, updated_by)
VALUES (${q(component.id)}, ${q(component.name)}, 1, 1, ${component.sortOrder}, ${now}, 'menu-sync')
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  is_active = 1,
  sort_order = excluded.sort_order,
  updated_at = excluded.updated_at,
  updated_by = 'menu-sync';`
    );
  }

  lines.push('UPDATE menu_items SET is_active = 0 WHERE id NOT IN (' + itemIds.map(q).join(', ') + ');');
  for (const item of menu.items) {
    lines.push(
      `INSERT INTO menu_items (id, name, description, price, category, is_addon, image_url, is_available, is_active, sort_order, updated_at, updated_by)
VALUES (${q(item.id)}, ${q(item.name)}, ${q(item.description)}, ${item.price}, ${q(item.category)}, ${item.isAddon ? 1 : 0}, ${item.imageUrl ? q(item.imageUrl) : 'NULL'}, 1, 1, ${item.sortOrder}, ${now}, 'menu-sync')
-- Note: on conflict only structure is refreshed; editor-owned content
-- (name/description/price/category/image_url) is preserved (ADR-0010).
ON CONFLICT(id) DO UPDATE SET
  is_addon = excluded.is_addon,
  sort_order = excluded.sort_order,
  updated_at = excluded.updated_at,
  updated_by = 'menu-sync';`
    );
  }

  // Remove links that are no longer declared, but keep links to components
  // that were removed from menu.json so the items stay unsellable and the
  // operator can see why.
  const pairCondition = menu.items
    .flatMap((item) => item.components.map((link) => `(${q(item.id)}, ${q(link.id)})`))
    .join(', ');
  if (pairCondition) {
    lines.push(
      `DELETE FROM menu_item_components
WHERE menu_item_id IN (${itemIds.map(q).join(', ')})
  AND component_id IN (${componentIds.map(q).join(', ')})
  AND (menu_item_id, component_id) NOT IN (${pairCondition});`
    );
  }

  for (const item of menu.items) {
    for (const link of item.components) {
      lines.push(
        `INSERT INTO menu_item_components (menu_item_id, component_id, is_optional)
VALUES (${q(item.id)}, ${q(link.id)}, ${link.optional ? 1 : 0})
ON CONFLICT(menu_item_id, component_id) DO UPDATE SET is_optional = excluded.is_optional;`
      );
    }
  }

  return lines.join('\n\n') + '\n';
}

// --- Main ---

const [menuRaw, schemaRaw] = await Promise.all([
  readFile(MENU_PATH, 'utf8'),
  readFile(SCHEMA_PATH, 'utf8')
]);

let menu;
let schema;
try {
  menu = JSON.parse(menuRaw);
  schema = JSON.parse(schemaRaw);
} catch (error) {
  fail(`JSON tidak valid: ${error.message}`);
}

const errors = [...validate(menu, schema), ...checkMenu(menu)];
if (errors.length) {
  console.error('menu-sync: menu.json tidak valid:');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `menu-sync: ${menu.components.length} komponen, ${menu.items.length} item, ` +
    `${menu.items.reduce((total, item) => total + item.components.length, 0)} link`
);

const sql = buildSql(menu);
await mkdir(TMP_DIR, { recursive: true });
const sqlPath = path.join(TMP_DIR, `menu-sync-${process.pid}.sql`);
await writeFile(sqlPath, sql, 'utf8');

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const result = spawnSync(
  npx,
  ['wrangler', 'd1', 'execute', DB_NAME, mode === 'remote' ? '--remote' : '--local', `--file=${sqlPath}`],
  { stdio: 'inherit', cwd: ROOT }
);

await unlink(sqlPath).catch(() => {});

if (result.error) fail(result.error.message);
if (result.status !== 0) {
  fail(`wrangler keluar dengan kode ${result.status}`);
}

console.log(`menu-sync: selesai (${mode})`);
