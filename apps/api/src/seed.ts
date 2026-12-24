import path from "node:path";
import { fileURLToPath } from "node:url";
import { hashPin } from "./auth/pins.js";
import { pool, query } from "./db.js";
import { migrate } from "./migrate.js";

async function upsertDevice(device: {
  name: string;
  location: string;
  ridesId: string;
  embedIp: string;
  mode: "Rides" | "Arcade";
}) {
  const existing = await query("SELECT id FROM devices WHERE name = $1", [device.name]);
  if (existing.rowCount) {
    await query("UPDATE devices SET rides_id = $2, embed_ip = $3, mode = $4, updated_at = now() WHERE name = $1", [
      device.name,
      device.ridesId,
      device.embedIp,
      device.mode,
    ]);
    return;
  }
  await query(
    `INSERT INTO devices (name, location, rides_id, embed_ip, scan_type, camera_location, admission_timeout_sec, mode)
     VALUES ($1,$2,$3,$4,'camera','back',90,$5)`,
    [device.name, device.location, device.ridesId, device.embedIp, device.mode],
  );
}

export async function seed(): Promise<void> {
  await migrate();

  await upsertDevice({
    name: "Front Counter iPad",
    location: "Front Counter",
    ridesId: "1",
    embedIp: "192.168.1.99",
    mode: "Rides",
  });
  await upsertDevice({
    name: "Bar iPad",
    location: "Bar",
    ridesId: "bar",
    embedIp: "192.168.1.89",
    mode: "Arcade",
  });
  await upsertDevice({
    name: "Mini Golf iPad",
    location: "Mini Golf",
    ridesId: "5",
    embedIp: "192.168.1.88",
    mode: "Rides",
  });

  const categories = [
    { bit: 1, name: "Rides", description: "Ride play privileges" },
    { bit: 2, name: "Arcade", description: "Arcade play privileges" },
    { bit: 4, name: "Mini Golf", description: "Mini golf play privileges" },
  ];
  for (const category of categories) {
    await query(
      `INSERT INTO game_categories (category_bit, name, description)
       VALUES ($1,$2,$3)
       ON CONFLICT (category_bit) DO NOTHING`,
      [category.bit, category.name, category.description],
    );
  }

  await query("DELETE FROM employees WHERE fm_employee_id LIKE 'seed-%'");

  const demoEmployees = [
    { id: "101", name: "Alex Rivera", login: "arivera", pin: "1234", level: "Level_4" },
    { id: "102", name: "Jordan Hale", login: "jhale", pin: "2468", level: "Level_1" },
    { id: "103", name: "Sam Nguyen", login: "snguyen", pin: "1357", level: "Level_3" },
  ];

  for (const employee of demoEmployees) {
    const pinHash = await hashPin(employee.pin);
    await query(
      `INSERT INTO employees (fm_employee_id, name, login_name, login_code_hash, role, privilege_level, active, synced_at)
       VALUES ($1,$2,$3,$4,$5,$5,TRUE, now())
       ON CONFLICT (fm_employee_id) DO UPDATE SET
         name = EXCLUDED.name,
         login_name = EXCLUDED.login_name,
         login_code_hash = EXCLUDED.login_code_hash,
         role = EXCLUDED.role,
         privilege_level = EXCLUDED.privilege_level,
         active = TRUE,
         updated_at = now()`,
      [employee.id, employee.name, employee.login, pinHash, employee.level],
    );
  }

  const rides = [
    { id: "1", name: "Himalaya", type: "Ride", credits: 20, swiper: "101", category: "Attraction" },
    { id: "2", name: "Bumper Cars", type: "Ride", credits: 15, swiper: "102", category: "Attraction" },
    { id: "3", name: "Skee-Ball", type: "Arcade", credits: 5, swiper: "201", category: "Video" },
    { id: "4", name: "Air Hockey", type: "Arcade", credits: 8, swiper: "202", category: "Video" },
    { id: "5", name: "Mini Golf", type: "Ride", credits: 12, swiper: "103", category: "Attraction" },
    { id: "6", name: "Ticket Window", type: "Arcade", credits: 4, swiper: "203", category: "Redemption" },
    { id: "7", name: "Candy Crane", type: "Arcade", credits: 6, swiper: "204", category: "Crane" },
    { id: "8", name: "Prize Merchandiser", type: "Arcade", credits: 10, swiper: "205", category: "Merchandiser" },
    { id: "9", name: "Kiddie Carousel", type: "Arcade", credits: 7, swiper: "206", category: "Kiddie Ride" },
  ];

  for (const ride of rides) {
    await query(
      `INSERT INTO rides_games (fm_game_id, name, type, arcade_category, credits, swiper_id, active, synced_at)
       VALUES ($1,$2,$3,$4,$5,$6,TRUE, now())
       ON CONFLICT (fm_game_id) DO UPDATE SET
         name = EXCLUDED.name,
         type = EXCLUDED.type,
         arcade_category = EXCLUDED.arcade_category,
         credits = EXCLUDED.credits,
         swiper_id = EXCLUDED.swiper_id,
         active = TRUE,
         updated_at = now()`,
      [ride.id, ride.name, ride.type, ride.category, ride.credits, ride.swiper],
    );
  }

  const himalaya = await query<{ id: string }>("SELECT id FROM rides_games WHERE fm_game_id = '1'");
  if (himalaya.rows[0]) {
    await query("DELETE FROM ride_rules WHERE ride_game_id = $1", [himalaya.rows[0].id]);
    await query(
      `INSERT INTO ride_rules (ride_game_id, rule_text, sort_order, synced_at) VALUES
       ($1, 'Must be 48 inches tall', 0, now()),
       ($1, 'Keep hands inside the ride', 1, now())`,
      [himalaya.rows[0].id],
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  await query(
    `UPDATE today_shifts
     SET cleanup_duty = CASE
       WHEN fm_employee_id = '101' THEN 'Himalaya floor'
       WHEN fm_employee_id = '102' THEN 'Front Counter'
       ELSE COALESCE(cleanup_duty, job_assignment)
     END
     WHERE shift_date = $1
       AND (cleanup_duty IS NULL OR fm_employee_id IN ('101', '102'))`,
    [today],
  );
  const existingShifts = await query("SELECT 1 FROM today_shifts WHERE shift_date = $1 LIMIT 1", [today]);
  if (!existingShifts.rowCount) {
    const alex = await query<{ id: string }>("SELECT id FROM employees WHERE fm_employee_id = '101'");
    const jordan = await query<{ id: string }>("SELECT id FROM employees WHERE fm_employee_id = '102'");
    await query(
      `INSERT INTO today_shifts (shift_date, employee_id, fm_employee_id, employee_name, section, start_time, end_time, break_info, time_of_day, job_assignment, cleanup_duty)
       VALUES
       ($1, $2, '101', 'Alex Rivera', 'Attractions', '10:00 AM', '6:00 PM', 'Break 1:00 PM–1:30 PM · Himalaya', 'Day', 'Himalaya', 'Himalaya floor'),
       ($1, $3, '102', 'Jordan Hale', 'Managers', '9:00 AM', '5:00 PM', 'Break 12:00 PM–12:30 PM · Counter', 'Day', 'Counter', 'Front Counter'),
       ($1, $2, '101', 'Alex Rivera', 'Attractions', '4:00 PM', 'CLOSE', 'Break 7:00 PM–7:30 PM · Himalaya', 'Night', 'Himalaya', 'Himalaya floor')`,
      [today, alex.rows[0]?.id ?? null, jordan.rows[0]?.id ?? null],
    );
  }

  await query(
    `INSERT INTO app_versions (version, released_at, notes)
     VALUES ('0.1.0', now(), 'Phase 1 foundation, FileMaker sync, and read-only Embed lookups')
     ON CONFLICT (version) DO NOTHING`,
  );

  const front = await query<{ id: string }>("SELECT id FROM devices WHERE location = 'Front Counter' LIMIT 1");
  const alex = await query<{ id: string }>("SELECT id FROM employees WHERE fm_employee_id = '101' LIMIT 1");
  const himalayaRide = await query<{ id: string }>("SELECT id FROM rides_games WHERE fm_game_id = '1' LIMIT 1");
  const existingMerge = await query("SELECT 1 FROM merge_cards_history LIMIT 1");
  if (!existingMerge.rowCount) {
    await query(
      `INSERT INTO merge_cards_history (
         device_id, employee_id, source_card, destination_card, transferred_cash, transferred_tickets, status, created_at
       ) VALUES
       ($1, $2, '0511180352', '0511180353', 12.50, 140, 'SUCCESS', now() - interval '2 hours'),
       ($1, $2, '0511180352', '0511180353', 4.00, 20, 'SUCCESS', now() - interval '1 day')`,
      [front.rows[0]?.id ?? null, alex.rows[0]?.id ?? null],
    );
  }
  const existingSession = await query("SELECT 1 FROM ride_sessions LIMIT 1");
  if (!existingSession.rowCount && himalayaRide.rows[0]) {
    const previous = await query<{ id: string }>(
      `INSERT INTO ride_sessions (device_id, employee_id, ride_game_id, started_at, ended_at, status)
       VALUES ($1, $2, $3, now() - interval '3 hours', now() - interval '2 hours', 'closed')
       RETURNING id`,
      [front.rows[0]?.id ?? null, alex.rows[0]?.id ?? null, himalayaRide.rows[0].id],
    );
    const admission = await query<{ id: string }>(
      `INSERT INTO ride_admissions (session_id, card_marking, quantity, status, created_at)
       VALUES ($1, '0511180352', 1, 'charged', now() - interval '3 hours')
       RETURNING id`,
      [previous.rows[0].id],
    );
    await query(
      `INSERT INTO swipe_results (
         admission_id, device_id, employee_id, ride_game_id, card_marking,
         payment_type, credits_charged, result_status, created_at
       ) VALUES ($1,$2,$3,$4,'0511180352','Credits',20,'SUCCESS', now() - interval '3 hours')`,
      [
        admission.rows[0].id,
        front.rows[0]?.id ?? null,
        alex.rows[0]?.id ?? null,
        himalayaRide.rows[0].id,
      ],
    );

    const yesterday = await query<{ id: string }>(
      `INSERT INTO ride_sessions (device_id, employee_id, ride_game_id, started_at, ended_at, status)
       VALUES ($1, $2, $3, now() - interval '1 day', now() - interval '1 day' + interval '20 minutes', 'closed')
       RETURNING id`,
      [front.rows[0]?.id ?? null, alex.rows[0]?.id ?? null, himalayaRide.rows[0].id],
    );
    const yesterdayAdmission = await query<{ id: string }>(
      `INSERT INTO ride_admissions (session_id, card_marking, quantity, status, created_at)
       VALUES ($1, '0511180352', 2, 'charged', now() - interval '1 day')
       RETURNING id`,
      [yesterday.rows[0].id],
    );
    await query(
      `INSERT INTO swipe_results (
         admission_id, device_id, employee_id, ride_game_id, card_marking,
         payment_type, credits_charged, result_status, created_at
       ) VALUES
       ($1,$2,$3,$4,'0511180352','Credits',20,'SUCCESS', now() - interval '1 day'),
       ($1,$2,$3,$4,'0511180352','Credits',20,'SUCCESS', now() - interval '1 day' + interval '1 minute')`,
      [
        yesterdayAdmission.rows[0].id,
        front.rows[0]?.id ?? null,
        alex.rows[0]?.id ?? null,
        himalayaRide.rows[0].id,
      ],
    );
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  seed()
    .then(async () => {
      console.log("Seed complete");
      await pool.end();
    })
    .catch(async (error) => {
      console.error(error);
      await pool.end();
      process.exit(1);
    });
}
