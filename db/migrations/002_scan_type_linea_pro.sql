ALTER TABLE devices DROP CONSTRAINT IF EXISTS devices_scan_type_check;
ALTER TABLE devices
  ADD CONSTRAINT devices_scan_type_check
  CHECK (scan_type IN ('camera', 'linea', 'pro', 'linea pro'));
