-- 圣诞树礼物 / 贺卡表
CREATE TABLE IF NOT EXISTS gifts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  text        TEXT    NOT NULL,
  name        TEXT    NOT NULL DEFAULT '',
  place       TEXT    NOT NULL CHECK (place IN ('box', 'tree')),
  slot        INTEGER,
  color       INTEGER,
  y           REAL,
  angle       REAL,
  status      TEXT    NOT NULL DEFAULT 'visible',  -- visible | hidden
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  client_hash TEXT    NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_gifts_created
  ON gifts (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_gifts_client
  ON gifts (client_hash, created_at DESC);

-- 一个礼物盒只能有一份可见礼物
CREATE UNIQUE INDEX IF NOT EXISTS idx_gifts_slot
  ON gifts (slot)
  WHERE slot IS NOT NULL AND status = 'visible';
