-- Phase 3: refunds, merge reporting, daily ride stats, and mocked notifications.
-- Card markings stay TEXT. History tables are retained.

ALTER TABLE rides_games
  ADD COLUMN IF NOT EXISTS arcade_category TEXT;

CREATE TABLE IF NOT EXISTS refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind TEXT NOT NULL CHECK (kind IN ('swipe', 'arcade', 'ride')),
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  swipe_result_id UUID REFERENCES swipe_results(id) ON DELETE SET NULL,
  ride_game_id UUID REFERENCES rides_games(id) ON DELETE SET NULL,
  card_marking TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 4),
  credits_refunded NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_type TEXT,
  reason TEXT,
  embed_command TEXT,
  result_status TEXT NOT NULL,
  fail_reason TEXT,
  raw_response JSONB,
  reported_to_fm_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS refunds_card_marking_idx ON refunds (card_marking);
CREATE INDEX IF NOT EXISTS refunds_created_at_idx ON refunds (created_at);
CREATE INDEX IF NOT EXISTS refunds_swipe_result_id_idx ON refunds (swipe_result_id);

CREATE TABLE IF NOT EXISTS daily_ride_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stats_date DATE NOT NULL,
  ride_game_id UUID REFERENCES rides_games(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  fm_employee_id TEXT,
  employee_name TEXT,
  successful_swipes INTEGER NOT NULL DEFAULT 0,
  parameter TEXT NOT NULL,
  mocked BOOLEAN NOT NULL DEFAULT TRUE,
  pushed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS daily_ride_stats_date_idx ON daily_ride_stats (stats_date);

CREATE TABLE IF NOT EXISTS notification_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel TEXT NOT NULL DEFAULT 'pushover',
  message TEXT NOT NULL,
  mocked BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
