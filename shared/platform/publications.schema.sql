-- Dedicated private PLATFORM_DB only. Not a migration of existing Firebase data.
CREATE TABLE IF NOT EXISTS app_publications (
  publication_key TEXT PRIMARY KEY,
  app_key TEXT NOT NULL,
  owner_site TEXT NOT NULL CHECK(owner_site='dx'),
  target_site TEXT NOT NULL CHECK(target_site IN ('lf','ya','sr')),
  app_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','active','revoked')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision >= 1),
  changed_by TEXT NOT NULL DEFAULT '',
  changed_site TEXT NOT NULL DEFAULT 'dx' CHECK(changed_site IN ('dx','lf','ya','sr')),
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS app_publications_target ON app_publications(target_site,status);
CREATE TABLE IF NOT EXISTS app_publication_events (
  publication_key TEXT NOT NULL,
  revision INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','active','revoked')),
  actor_uid TEXT NOT NULL,
  actor_site TEXT NOT NULL,
  event_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(publication_key,revision)
);
CREATE TRIGGER IF NOT EXISTS app_publication_insert_event AFTER INSERT ON app_publications
BEGIN
  INSERT INTO app_publication_events(publication_key,revision,status,actor_uid,actor_site)
  VALUES(NEW.publication_key,NEW.revision,NEW.status,NEW.created_by,'dx');
END;
CREATE TRIGGER IF NOT EXISTS app_publication_update_event AFTER UPDATE ON app_publications
WHEN NEW.revision = OLD.revision + 1
BEGIN
  INSERT INTO app_publication_events(publication_key,revision,status,actor_uid,actor_site)
  VALUES(NEW.publication_key,NEW.revision,NEW.status,NEW.changed_by,NEW.changed_site);
END;

-- Recipient preferences are independent of source app data and existing desktop layouts.
CREATE TABLE IF NOT EXISTS app_publication_preferences (
  target_site TEXT NOT NULL CHECK(target_site IN ('lf','ya','sr')),
  scope_key TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision >= 1),
  selections_json TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(target_site,scope_key)
);
