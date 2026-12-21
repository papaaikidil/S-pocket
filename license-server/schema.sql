-- Skema D1 untuk server lisensi S-pocket. Jalankan sekali:
--   npx wrangler d1 execute spocket-license --remote --file=./schema.sql
CREATE TABLE IF NOT EXISTS licenses (
  code             TEXT PRIMARY KEY,
  plan             TEXT NOT NULL,              -- monthly | yearly | lifetime
  status           TEXT NOT NULL DEFAULT 'active', -- active | revoked
  duration_days    INTEGER,                    -- NULL = seumur hidup
  created_at       INTEGER NOT NULL,
  activated_at     INTEGER,
  expires_at       INTEGER,                    -- diisi saat aktivasi pertama; NULL = seumur hidup
  device_id        TEXT,
  device_name      TEXT,
  last_seen        INTEGER,
  last_transfer_at INTEGER,
  note             TEXT
);

-- Pengaturan internal (kunci tanda tangan dibuat otomatis oleh server pada pemakaian pertama).
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
