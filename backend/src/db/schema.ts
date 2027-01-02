import { exec } from './database.js';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id                     TEXT PRIMARY KEY,
  telegram_id            INTEGER NOT NULL UNIQUE,
  username               TEXT,
  first_name             TEXT NOT NULL DEFAULT 'Игрок',
  last_name              TEXT,
  photo_url              TEXT,
  language_code          TEXT,
  is_premium             INTEGER NOT NULL DEFAULT 0,
  coins                  INTEGER NOT NULL DEFAULT 0,
  gram                   INTEGER NOT NULL DEFAULT 0,
  role                   TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin','owner')),
  is_banned              INTEGER NOT NULL DEFAULT 0,
  daily_bonus_at         TEXT,
  equipped_frame         TEXT,
  equipped_badge         TEXT,
  created_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at           TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token         TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  origin        TEXT NOT NULL DEFAULT 'telegram',
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS items (
  id             TEXT PRIMARY KEY,
  slug           TEXT NOT NULL UNIQUE,
  name           TEXT NOT NULL,
  collection     TEXT NOT NULL,
  rarity         TEXT NOT NULL CHECK (rarity IN ('common','uncommon','rare','epic','legendary')),
  value_coins    INTEGER NOT NULL CHECK (value_coins >= 0),
  source         TEXT NOT NULL DEFAULT 'gramloot',
  external_id    TEXT,
  image_url      TEXT NOT NULL,
  description    TEXT,
  status         TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','hidden')),
  created_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_items_external ON items(external_id) WHERE external_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_items (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id      TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  source       TEXT NOT NULL DEFAULT 'case',
  acquired_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  used_at      TEXT,
  used_reason  TEXT
);
CREATE INDEX IF NOT EXISTS idx_user_items_user ON user_items(user_id, acquired_at);

CREATE TABLE IF NOT EXISTS cases (
  id           TEXT PRIMARY KEY,
  slug         TEXT NOT NULL UNIQUE,
  name         TEXT NOT NULL,
  description  TEXT,
  price_coins  INTEGER NOT NULL CHECK (price_coins > 0),
  image_url    TEXT NOT NULL,
  accent       TEXT NOT NULL DEFAULT '#229ED9',
  is_active    INTEGER NOT NULL DEFAULT 1,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_items (
  case_id  TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  item_id  TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  weight   INTEGER NOT NULL CHECK (weight > 0),
  PRIMARY KEY (case_id, item_id)
);

CREATE TABLE IF NOT EXISTS game_configs (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rounds (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game            TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  bet             INTEGER NOT NULL DEFAULT 0,
  payout          INTEGER NOT NULL DEFAULT 0,
  result          TEXT NOT NULL,
  created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_rounds_user ON rounds(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ledger (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  currency      TEXT NOT NULL CHECK (currency IN ('coins','gram')),
  delta         INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  type          TEXT NOT NULL,
  ref_id        TEXT,
  note          TEXT,
  created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_ledger_user ON ledger(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_ref ON ledger(user_id, type, ref_id)
  WHERE ref_id IS NOT NULL AND type IN ('case_drop','rocket_payout','slots_payout','daily_bonus','payment');

CREATE TABLE IF NOT EXISTS cosmetics (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL CHECK (kind IN ('frame','badge','banner')),
  price_gram   INTEGER NOT NULL CHECK (price_gram >= 0),
  preview      TEXT NOT NULL,
  description  TEXT,
  is_active    INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS user_cosmetics (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cosmetic_id  TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  acquired_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, cosmetic_id)
);

CREATE TABLE IF NOT EXISTS payments (
  id                     TEXT PRIMARY KEY,
  user_id                TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  package_id             TEXT NOT NULL,
  package_title          TEXT NOT NULL,
  gram_amount            INTEGER NOT NULL,
  stars_amount           INTEGER NOT NULL,
  status                 TEXT NOT NULL DEFAULT 'pending'
                          CHECK (status IN ('pending','paid','cancelled','failed','refunded')),
  invoice_payload        TEXT NOT NULL UNIQUE,
  invoice_url            TEXT,
  telegram_charge_id     TEXT UNIQUE,
  provider_charge_id     TEXT,
  created_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at                TEXT,
  updated_at             TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  raw_update             TEXT
);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_charge ON payments(telegram_charge_id) WHERE telegram_charge_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS import_batches (
  id           TEXT PRIMARY KEY,
  source       TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'preview' CHECK (status IN ('preview','confirmed','cancelled')),
  note         TEXT,
  created_by   TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  confirmed_at TEXT
);

CREATE TABLE IF NOT EXISTS import_items (
  id         TEXT PRIMARY KEY,
  batch_id   TEXT NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
  payload    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'valid' CHECK (status IN ('valid','invalid','duplicate')),
  reason     TEXT,
  item_id    TEXT
);
CREATE INDEX IF NOT EXISTS idx_import_items_batch ON import_items(batch_id);

CREATE TABLE IF NOT EXISTS admin_audit (
  id          TEXT PRIMARY KEY,
  actor_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL,
  target      TEXT,
  payload     TEXT,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit(created_at DESC);

CREATE TABLE IF NOT EXISTS rocket_rounds (
  id          TEXT PRIMARY KEY,
  crash_point REAL NOT NULL,
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER,
  status      TEXT NOT NULL CHECK (status IN ('waiting','running','crashed')),
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS rocket_bets (
  id           TEXT PRIMARY KEY,
  round_id     TEXT NOT NULL REFERENCES rocket_rounds(id) ON DELETE CASCADE,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount       INTEGER NOT NULL,
  auto_cashout REAL,
  cashed_out   INTEGER NOT NULL DEFAULT 0,
  multiplier   REAL,
  payout       INTEGER,
  created_at   TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (round_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_rocket_bets_user ON rocket_bets(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export function applySchema(): void {
  exec(SCHEMA_SQL);
}
