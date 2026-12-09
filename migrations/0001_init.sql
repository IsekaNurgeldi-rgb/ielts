-- BANDROOM core schema (Cloudflare D1 / SQLite). All timestamps are UTC epoch milliseconds.

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('SUBSCRIPTION','COURSE','EXAM_PACK')),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
  currency TEXT NOT NULL DEFAULT 'KZT',
  access_days INTEGER NOT NULL CHECK (access_days > 0),
  exam_attempts INTEGER NOT NULL DEFAULT 0,
  courses TEXT NOT NULL DEFAULT '[]',          -- JSON array of course ids
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,                          -- internal Client ID, e.g. BR-7K2Q9X
  name TEXT NOT NULL,
  contact TEXT NOT NULL,                        -- e-mail or phone given in application
  target_band REAL,
  weekly_minutes INTEGER NOT NULL DEFAULT 180,
  status TEXT NOT NULL DEFAULT 'PENDING_ACTIVATION' CHECK (status IN ('PENDING_ACTIVATION','ACTIVE','BLOCKED')),
  activated_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_users_name ON users(name);

CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  target_band REAL,
  comment TEXT,
  product_id TEXT NOT NULL REFERENCES products(id),
  price_minor INTEGER NOT NULL,                 -- snapshot at application time
  currency TEXT NOT NULL,
  access_days INTEGER NOT NULL,
  exam_attempts INTEGER NOT NULL,
  courses TEXT NOT NULL,
  status TEXT NOT NULL,
  user_id TEXT REFERENCES users(id),
  free_grant INTEGER NOT NULL DEFAULT 0,
  start_mode TEXT NOT NULL DEFAULT 'ON_ACTIVATION' CHECK (start_mode IN ('ON_ACTIVATION','IMMEDIATE')),
  approved_at INTEGER,
  approved_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_app_status ON applications(status, created_at);

CREATE TABLE payments (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL REFERENCES applications(id),
  amount_minor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING','CONFIRMED','FAILED','CANCELLED','REFUNDED')),
  confirmed_by TEXT,
  confirmed_at INTEGER,
  note TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX uq_payment_app ON payments(application_id);

CREATE TABLE entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  application_id TEXT NOT NULL REFERENCES applications(id),
  courses TEXT NOT NULL,
  exam_attempts_total INTEGER NOT NULL,
  exam_attempts_used INTEGER NOT NULL DEFAULT 0,
  access_days INTEGER NOT NULL,
  starts_at INTEGER,                            -- NULL until first activation
  ends_at INTEGER,
  revoked_at INTEGER,
  revoke_reason TEXT,
  created_at INTEGER NOT NULL,
  CHECK (exam_attempts_used <= exam_attempts_total)
);
CREATE UNIQUE INDEX uq_entitlement_app ON entitlements(application_id); -- one grant per application
CREATE INDEX idx_ent_user ON entitlements(user_id);

CREATE TABLE activation_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK (purpose IN ('ACTIVATION','RECOVERY')),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  used_session TEXT,                            -- session id that consumed the token (race guard)
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  prev_token_hash TEXT,                         -- grace window for concurrent tabs during rotation
  rotated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked_at INTEGER,
  revoke_reason TEXT
);
-- One active session per account, enforced by the database.
CREATE UNIQUE INDEX uq_one_active_session ON sessions(user_id) WHERE revoked_at IS NULL;
CREATE INDEX idx_sess_prev ON sessions(prev_token_hash);

CREATE TABLE recovery_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING','APPROVED','REJECTED')),
  decided_by TEXT,
  created_at INTEGER NOT NULL,
  decided_at INTEGER
);

CREATE TABLE security_events (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  type TEXT NOT NULL,
  detail TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO','WARN','CRITICAL')),
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_sec_user ON security_events(user_id, created_at);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,                          -- 'tg:<id>', 'system', 'user:<id>'
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT,
  created_at INTEGER NOT NULL
);

-- Transactional outbox for Telegram notifications.
CREATE TABLE outbox (
  id TEXT PRIMARY KEY,
  dedup_key TEXT NOT NULL UNIQUE,
  chat_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING','SENT','FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL,
  last_error TEXT,
  created_at INTEGER NOT NULL,
  sent_at INTEGER
);
CREATE INDEX idx_outbox_due ON outbox(status, next_attempt_at);

CREATE TABLE tg_updates (
  update_id INTEGER PRIMARY KEY,
  received_at INTEGER NOT NULL
);

-- Opaque callback operations: callback_data carries only the short id.
CREATE TABLE tg_ops (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  action TEXT NOT NULL,
  args TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE tg_admin_state (
  admin_id TEXT PRIMARY KEY,
  awaiting TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE support_tickets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  attempt_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('OPEN','RESOLVED')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);

-- Exams: immutable versions.
CREATE TABLE exam_versions (
  id TEXT PRIMARY KEY,                          -- e.g. academic-01@1
  exam_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,                        -- JSON incl. answer key (never sent to client)
  created_at INTEGER NOT NULL,
  UNIQUE (exam_id, version)
);

CREATE TABLE exam_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  exam_version_id TEXT NOT NULL REFERENCES exam_versions(id),
  entitlement_id TEXT NOT NULL REFERENCES entitlements(id),
  status TEXT NOT NULL,
  answers TEXT NOT NULL DEFAULT '{}',
  answers_version INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  deadline_at INTEGER NOT NULL,
  submitted_at INTEGER,
  result TEXT,
  updated_at INTEGER NOT NULL
);
-- At most one open attempt per user and exam: re-opening the page reuses it.
CREATE UNIQUE INDEX uq_open_attempt ON exam_attempts(user_id, exam_version_id) WHERE status IN ('CREATED','IN_PROGRESS');
CREATE INDEX idx_attempt_user ON exam_attempts(user_id);

CREATE TABLE lesson_progress (
  user_id TEXT NOT NULL REFERENCES users(id),
  lesson_id TEXT NOT NULL,
  best_score REAL NOT NULL DEFAULT 0,
  completed_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
);

CREATE TABLE practice_results (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic TEXT NOT NULL,
  skill TEXT NOT NULL,
  correct INTEGER NOT NULL,
  is_check INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_practice_user_topic ON practice_results(user_id, topic);

CREATE TABLE error_notebook (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  skill TEXT NOT NULL,
  task_type TEXT NOT NULL,
  item_key TEXT NOT NULL,
  user_answer TEXT NOT NULL,
  correct_answer TEXT,
  explanation TEXT,
  topic TEXT NOT NULL,
  lesson_id TEXT,
  repeat_count INTEGER NOT NULL DEFAULT 1,
  fixed INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, item_key)
);

CREATE TABLE vocabulary (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  word TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, word)
);

CREATE TABLE ai_messages (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ai_user ON ai_messages(user_id, created_at);

CREATE TABLE ai_usage (
  user_id TEXT NOT NULL,
  day TEXT NOT NULL,                            -- YYYY-MM-DD UTC
  requests INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  tokens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
);
