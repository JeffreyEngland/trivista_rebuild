import bcrypt from "bcryptjs";

const PIN_ROUNDS = 12;

export function normalizePin(pin: string): string {
  return pin.trim();
}

export function isNumericPin(pin: string): boolean {
  return /^\d{4}$/.test(normalizePin(pin));
}

export async function hashPin(pin: string): Promise<string> {
  const normalized = normalizePin(pin);
  if (!normalized) {
    throw new Error("PIN is required");
  }
  return bcrypt.hash(normalized, PIN_ROUNDS);
}

export async function verifyPin(pin: string, hash: string): Promise<boolean> {
  return bcrypt.compare(normalizePin(pin), hash);
}
