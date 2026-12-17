-- Additive only: preserves existing posts, media, settings, and legacy KV audit history.
CREATE TABLE IF NOT EXISTS studio_audit (
  id TEXT PRIMARY KEY,
  at INTEGER NOT NULL,
  body TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_studio_audit_at ON studio_audit(at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_feed ON posts(status, COALESCE(json_extract(body, '$.pinned'), 0) DESC, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_posts_category_feed ON posts(status, json_extract(body, '$.category'), COALESCE(json_extract(body, '$.pinned'), 0) DESC, created_at DESC, id DESC);
