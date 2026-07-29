PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_state (
  key TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS directory_roots (
  id TEXT PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  selected INTEGER NOT NULL DEFAULT 1 CHECK (selected IN (0, 1)),
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  available INTEGER NOT NULL CHECK (available IN (0, 1)),
  payload_json TEXT NOT NULL,
  last_seen_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  namespace TEXT,
  description TEXT NOT NULL,
  source_type TEXT NOT NULL,
  health TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
  tags_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS revisions (
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  tree_hash TEXT NOT NULL,
  short_revision TEXT NOT NULL,
  location_count INTEGER NOT NULL,
  PRIMARY KEY (skill_id, tree_hash)
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  root_id TEXT NOT NULL,
  root_name TEXT NOT NULL,
  path TEXT NOT NULL,
  display_path TEXT NOT NULL,
  tree_hash TEXT NOT NULL,
  short_revision TEXT NOT NULL,
  is_symlink INTEGER NOT NULL CHECK (is_symlink IN (0, 1)),
  read_only INTEGER NOT NULL CHECK (read_only IN (0, 1)),
  agent_ids_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS locations_skill_id_idx ON locations(skill_id);
CREATE INDEX IF NOT EXISTS locations_root_id_idx ON locations(root_id);

CREATE TABLE IF NOT EXISTS skill_agents (
  skill_id TEXT NOT NULL REFERENCES skills(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL,
  PRIMARY KEY (skill_id, agent_id)
);

CREATE TABLE IF NOT EXISTS scan_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trigger TEXT NOT NULL,
  status TEXT NOT NULL,
  roots_scanned INTEGER NOT NULL,
  manifests_found INTEGER NOT NULL,
  logical_skills INTEGER NOT NULL,
  issue_count INTEGER NOT NULL,
  elapsed_ms INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sources (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  requested_ref TEXT NOT NULL,
  resolved_revision TEXT,
  status TEXT NOT NULL,
  trust TEXT NOT NULL,
  last_checked_at INTEGER,
  error TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (url, requested_ref)
);

CREATE TABLE IF NOT EXISTS activity_events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  context TEXT
);

CREATE INDEX IF NOT EXISTS activity_created_at_idx ON activity_events(created_at DESC);
