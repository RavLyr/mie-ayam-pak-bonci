-- Menu item preview images. The path lives in menu.json and is synced into
-- D1 like names and prices; the image files themselves are static assets.
ALTER TABLE menu_items ADD COLUMN image_url TEXT;
