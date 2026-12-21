PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  gender TEXT NOT NULL DEFAULT 'female' CHECK (gender IN ('female', 'male')),
  partner_id TEXT NULL REFERENCES users(id) ON DELETE SET NULL,
  partner_name TEXT NULL,
  partner_gender TEXT NULL CHECK (partner_gender IS NULL OR partner_gender IN ('female', 'male')),
  theme_background TEXT NOT NULL DEFAULT '',
  custom_bg_path TEXT NULL,
  period_icon TEXT NOT NULL DEFAULT '🩸',
  average_cycle_length INTEGER NOT NULL DEFAULT 28 CHECK (average_cycle_length BETWEEN 18 AND 60),
  average_period_length INTEGER NOT NULL DEFAULT 5 CHECK (average_period_length BETWEEN 2 AND 10),
  pregnancy_start_date TEXT NULL,
  locale TEXT NOT NULL DEFAULT 'vi' CHECK (locale IN ('vi', 'en')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_partner ON users(partner_id);

CREATE TABLE IF NOT EXISTS cycles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL,
  period_end_date TEXT NULL,
  notes TEXT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cycles_user_start_active
  ON cycles(user_id, start_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_cycles_user_updated
  ON cycles(user_id, updated_at);

CREATE TABLE IF NOT EXISTS daily_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date TEXT NOT NULL,
  bleeding TEXT NULL CHECK (bleeding IS NULL OR bleeding IN ('light', 'medium', 'heavy')),
  discharge TEXT NULL CHECK (discharge IS NULL OR discharge IN ('none', 'light', 'creamy', 'eggwhite', 'heavy')),
  symptoms_json TEXT NOT NULL DEFAULT '[]',
  moods_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  deleted_at INTEGER NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_logs_user_date_active
  ON daily_logs(user_id, log_date) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_daily_logs_user_updated
  ON daily_logs(user_id, updated_at);

CREATE TABLE IF NOT EXISTS sync_outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('profile', 'cycle', 'daily_log')),
  entity_id TEXT NOT NULL,
  operation TEXT NOT NULL CHECK (operation IN ('upsert', 'delete')),
  payload_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
