import type pg from "pg";
import { hashPin } from "../auth/pins.js";
import { config } from "../config.js";
import { query, withTransaction } from "../db.js";
import { fetchFileMakerPayload, fileMakerJobs } from "./client.js";
import {
  formatBreakInfo,
  parseEmployeeRows,
  parseRideRows,
  parseRideRuleRows,
  parseShiftRows,
} from "./parse.js";

export type SyncResult = {
  job: string;
  rowCount: number;
  mocked: boolean;
};

async function recordSync(job: string, rowCount: number, error?: string): Promise<void> {
  await query(
    `INSERT INTO sync_state (job, last_success_at, last_error, row_count, updated_at)
     VALUES ($1, CASE WHEN $3::text IS NULL THEN now() ELSE NULL END, $3, $2, now())
     ON CONFLICT (job) DO UPDATE SET
       last_success_at = CASE WHEN EXCLUDED.last_error IS NULL THEN now() ELSE sync_state.last_success_at END,
       last_error = EXCLUDED.last_error,
       row_count = COALESCE(EXCLUDED.row_count, sync_state.row_count),
       updated_at = now()`,
    [job, rowCount, error ?? null],
  );
}

function parseShiftDate(value: string): string {
  const trimmed = value.trim();
  const mdY = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdY) {
    const [, month, day, year] = mdY;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return new Date().toISOString().slice(0, 10);
}

export async function syncEmployees(): Promise<SyncResult> {
  try {
    const payload = await fetchFileMakerPayload(fileMakerJobs.employees);
    const rows = parseEmployeeRows(payload);
    const seen = new Set<string>();

    await withTransaction(async (client) => {
      for (const row of rows) {
        seen.add(row.fmEmployeeId);
        const pinHash = await hashPin(row.pin);
        const name = `${row.firstName} ${row.lastName}`.trim();
        await client.query(
          `INSERT INTO employees (fm_employee_id, name, login_name, login_code_hash, role, privilege_level, active, synced_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5, TRUE, now(), now())
           ON CONFLICT (fm_employee_id) DO UPDATE SET
             name = EXCLUDED.name,
             login_name = EXCLUDED.login_name,
             login_code_hash = EXCLUDED.login_code_hash,
             role = EXCLUDED.role,
             privilege_level = EXCLUDED.privilege_level,
             active = TRUE,
             synced_at = now(),
             updated_at = now()`,
          [row.fmEmployeeId, name, row.loginName || null, pinHash, row.privilegeLevel || "Level_4"],
        );
      }

      if (seen.size > 0) {
        await client.query(
          `UPDATE employees SET active = FALSE, updated_at = now()
           WHERE fm_employee_id <> ALL($1::text[])`,
          [Array.from(seen)],
        );
      }
    });

    await recordSync("employees", rows.length);
    return { job: "employees", rowCount: rows.length, mocked: config.filemaker.mock };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Employee sync failed";
    await recordSync("employees", 0, message);
    throw error;
  }
}

export async function syncShifts(): Promise<SyncResult> {
  try {
    const payload = await fetchFileMakerPayload(fileMakerJobs.shifts);
    const rows = parseShiftRows(payload);
    const dates = new Set(rows.map((row) => parseShiftDate(row.shiftDate)));
    if (dates.size === 0) {
      dates.add(new Date().toISOString().slice(0, 10));
    }

    await withTransaction(async (client) => {
      for (const date of dates) {
        await client.query("DELETE FROM today_shifts WHERE shift_date = $1", [date]);
      }
      for (const row of rows) {
        const employee = await client.query<{ id: string }>(
          "SELECT id FROM employees WHERE fm_employee_id = $1",
          [row.fmEmployeeId],
        );
        await client.query(
          `INSERT INTO today_shifts (
             shift_date, employee_id, fm_employee_id, employee_name, section,
             start_time, end_time, break_info, time_of_day, job_assignment, cleanup_duty, synced_at
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())`,
          [
            parseShiftDate(row.shiftDate),
            employee.rows[0]?.id ?? null,
            row.fmEmployeeId,
            row.employeeName || "Unknown",
            row.section || null,
            row.startTime || null,
            row.endTime || null,
            formatBreakInfo(row.breakStart, row.breakEnd, row.jobAssignment, row.cleanupDuty) || null,
            row.timeOfDay || null,
            row.jobAssignment || null,
            row.cleanupDuty || null,
          ],
        );
      }
    });

    await recordSync("shifts", rows.length);
    return { job: "shifts", rowCount: rows.length, mocked: config.filemaker.mock };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Shift sync failed";
    await recordSync("shifts", 0, message);
    throw error;
  }
}

export async function syncRides(): Promise<SyncResult> {
  try {
    const payload = await fetchFileMakerPayload(fileMakerJobs.rides);
    const rows = parseRideRows(payload);

    await withTransaction(async (client) => {
      for (const row of rows) {
        await client.query(
          `INSERT INTO rides_games (fm_game_id, name, type, arcade_category, credits, swiper_id, active, synced_at, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7, now(), now())
           ON CONFLICT (fm_game_id) DO UPDATE SET
             name = EXCLUDED.name,
             type = EXCLUDED.type,
             arcade_category = COALESCE(rides_games.arcade_category, EXCLUDED.arcade_category),
             credits = EXCLUDED.credits,
             swiper_id = EXCLUDED.swiper_id,
             active = EXCLUDED.active,
             synced_at = now(),
             updated_at = now()`,
          [
            row.fmGameId,
            row.name,
            row.type,
            row.type.toLowerCase() === "arcade" ? "Video" : "Attraction",
            row.credits,
            row.swiperId,
            row.active,
          ],
        );
      }
    });

    await recordSync("rides", rows.length);
    return { job: "rides", rowCount: rows.length, mocked: config.filemaker.mock };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ride sync failed";
    await recordSync("rides", 0, message);
    throw error;
  }
}

export async function syncRideRules(fmGameId?: string): Promise<SyncResult> {
  try {
    const games = fmGameId
      ? [{ fm_game_id: fmGameId }]
      : (await query<{ fm_game_id: string }>("SELECT fm_game_id FROM rides_games WHERE active = TRUE")).rows;

    let rowCount = 0;
    await withTransaction(async (client: pg.PoolClient) => {
      for (const game of games) {
        const payload = await fetchFileMakerPayload(fileMakerJobs.rideRules(game.fm_game_id));
        const rules = parseRideRuleRows(payload, game.fm_game_id);
        const ride = await client.query<{ id: string }>("SELECT id FROM rides_games WHERE fm_game_id = $1", [
          game.fm_game_id,
        ]);
        const rideId = ride.rows[0]?.id;
        if (!rideId) continue;
        await client.query("DELETE FROM ride_rules WHERE ride_game_id = $1", [rideId]);
        for (const [index, rule] of rules.entries()) {
          await client.query(
            `INSERT INTO ride_rules (ride_game_id, rule_text, sort_order, synced_at)
             VALUES ($1, $2, $3, now())`,
            [rideId, rule.ruleText, rule.sortOrder ?? index],
          );
          rowCount += 1;
        }
      }
    });

    await recordSync("ride_rules", rowCount);
    return { job: "ride_rules", rowCount, mocked: config.filemaker.mock };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ride rule sync failed";
    await recordSync("ride_rules", 0, message);
    throw error;
  }
}

export async function refreshShiftsIfStale(maxAgeMinutes = 30): Promise<void> {
  const state = await query<{ last_success_at: Date | null }>(
    "SELECT last_success_at FROM sync_state WHERE job = 'shifts'",
  );
  const last = state.rows[0]?.last_success_at;
  if (last && Date.now() - new Date(last).getTime() < maxAgeMinutes * 60 * 1000) {
    return;
  }
  try {
    await syncShifts();
  } catch {
    // Login should still succeed with cached shifts when the venue LAN is down.
  }
}

export async function getSyncStatus() {
  const result = await query(
    "SELECT job, last_success_at, last_error, row_count, updated_at FROM sync_state ORDER BY job",
  );
  return result.rows;
}
