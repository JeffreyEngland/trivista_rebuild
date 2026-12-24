-- AttractionsEmbed Phase 1 schema
-- Card markings are TEXT so leading zeros and 8- or 10-digit values are preserved.
-- History tables are retained permanently (no daily wipe).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  location TEXT NOT NULL,
  rides_id TEXT,
  embed_ip TEXT NOT NULL,
  scan_type TEXT NOT NULL DEFAULT 'camera' CHECK (scan_type IN ('camera', 'linea', 'pro')),
  camera_location TEXT NOT NULL DEFAULT 'back' CHECK (camera_location IN ('front', 'back')),
  admission_timeout_sec INTEGER NOT NULL DEFAULT 90 CHECK (admission_timeout_sec > 0),
  mode TEXT NOT NULL DEFAULT 'Rides' CHECK (mode IN ('Rides', 'Arcade')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fm_employee_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  login_name TEXT,
  login_code_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Level_4',
  privilege_level TEXT NOT NULL DEFAULT 'Level_4',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE rides_games (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  fm_game_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'Ride',
  credits NUMERIC(12, 2) NOT NULL DEFAULT 0,
  swiper_id TEXT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE ride_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ride_game_id UUID NOT NULL REFERENCES rides_games(id) ON DELETE CASCADE,
  rule_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ride_rules_ride_game_id_idx ON ride_rules (ride_game_id, sort_order);

CREATE TABLE game_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_bit INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT
);

CREATE TABLE today_shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_date DATE NOT NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  fm_employee_id TEXT,
  employee_name TEXT NOT NULL,
  section TEXT,
  start_time TEXT,
  end_time TEXT,
  break_info TEXT,
  time_of_day TEXT,
  job_assignment TEXT,
  cleanup_duty TEXT,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX today_shifts_date_idx ON today_shifts (shift_date);

CREATE TABLE ride_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  ride_game_id UUID REFERENCES rides_games(id) ON DELETE SET NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'open'
);

CREATE TABLE ride_admissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES ride_sessions(id) ON DELETE CASCADE,
  card_marking TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity >= 1 AND quantity <= 10),
  barcode_data TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX ride_admissions_card_marking_idx ON ride_admissions (card_marking);

CREATE TABLE swipe_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admission_id UUID NOT NULL REFERENCES ride_admissions(id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  ride_game_id UUID REFERENCES rides_games(id) ON DELETE SET NULL,
  card_marking TEXT NOT NULL,
  payment_type TEXT CHECK (payment_type IN ('Time Play', 'Play Privilige', 'Credits')),
  credits_charged NUMERIC(12, 2),
  result_status TEXT NOT NULL CHECK (result_status IN ('SUCCESS', 'FAILED')),
  raw_response JSONB,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX swipe_results_card_marking_idx ON swipe_results (card_marking);
CREATE INDEX swipe_results_created_at_idx ON swipe_results (created_at);

CREATE TABLE merge_cards_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  employee_id UUID REFERENCES employees(id) ON DELETE SET NULL,
  source_card TEXT NOT NULL,
  destination_card TEXT NOT NULL,
  transferred_cash NUMERIC(12, 2),
  transferred_bonus NUMERIC(12, 2),
  transferred_tickets NUMERIC(12, 2),
  status TEXT NOT NULL,
  reported_to_fm_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE app_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version TEXT NOT NULL UNIQUE,
  released_at TIMESTAMPTZ,
  notes TEXT
);

CREATE TABLE version_fixes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  app_version_id UUID REFERENCES app_versions(id) ON DELETE CASCADE,
  fix_text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sync_state (
  job TEXT PRIMARY KEY,
  last_success_at TIMESTAMPTZ,
  last_error TEXT,
  row_count INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
