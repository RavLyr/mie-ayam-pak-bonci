-- Menu editor support (ADR-0010). D1 becomes the runtime source of truth
-- for item content; menu_items.image_url already exists from 0002 and now
-- points at /media/* (R2). The editor needs to show hidden items too, and
-- a partial index keeps the public menu query fast.
CREATE INDEX IF NOT EXISTS idx_items_active_sort
  ON menu_items(is_active, category, sort_order);
