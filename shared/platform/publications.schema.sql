-- Private publication records; apply only to a dedicated PLATFORM_DB binding.
CREATE TABLE IF NOT EXISTS app_publications (
  publication_key TEXT PRIMARY KEY,
  app_key TEXT NOT NULL,
  owner_site TEXT NOT NULL CHECK(owner_site='dx'),
  target_site TEXT NOT NULL CHECK(target_site IN ('lf','ya','sr')),
  app_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','revoked')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS app_publications_target ON app_publications(target_site,status);
