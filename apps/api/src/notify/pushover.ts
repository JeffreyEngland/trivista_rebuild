import { config } from "../config.js";
import { query } from "../db.js";

export async function notifyRefund(message: string): Promise<{ mocked: boolean }> {
  await query(
    `INSERT INTO notification_log (channel, message, mocked)
     VALUES ('pushover', $1, TRUE)`,
    [message],
  );

  // Phase 3 mocked build records the alert and never calls the live Pushover API.
  void config.pushover;
  return { mocked: true };
}
