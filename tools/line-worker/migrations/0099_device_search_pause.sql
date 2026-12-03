-- 2026-12-03 大隆さん承認: 同じ端末から異常な検索が続いたら、その端末の検索を止める（解除はお問い合わせ）。
-- 指示書: docs/handoff/claude-inbox/2026-12-03-cowork-device-search-pause.md / src/device-search-pause.mjs
-- 新しい表だけ。既存の表・行は変えない。検索文・IP・visitor_id は入れない（ハッシュのみ）。
-- 表が無い間は、アプリは数えも止めもしない（検索はそのまま通る）。
CREATE TABLE IF NOT EXISTS device_search_log (
  device_key TEXT NOT NULL,
  session_key TEXT NOT NULL DEFAULT '',
  occurred_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_device_search_log_device_time ON device_search_log (device_key, occurred_at);
CREATE INDEX IF NOT EXISTS idx_device_search_log_time ON device_search_log (occurred_at);

CREATE TABLE IF NOT EXISTS device_pauses (
  device_key TEXT PRIMARY KEY,
  ref_code TEXT NOT NULL UNIQUE,
  reason TEXT NOT NULL CHECK (reason IN ('SESSIONS_3H', 'SEARCHES_1H', 'SEARCHES_24H')),
  mode TEXT NOT NULL CHECK (mode IN ('log', 'enforce')),
  paused_at TEXT NOT NULL,
  released_at TEXT,
  released_note TEXT
);
