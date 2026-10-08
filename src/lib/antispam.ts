export const BOOKING_COOLDOWN_MS = 30_000;
export const BOOKING_TS_KEY = "last_booking_at";
export const MAX_NAME = 100;

/** Trim + collapse whitespace + hard cap length. */
export const clean = (v: string, max = MAX_NAME) => v.replace(/\s+/g, " ").trim().slice(0, max);

/** Bots fill every field; humans never see the honeypot. */
export const isBot = (honeypot: string) => honeypot.trim() !== "";

/** Remaining cooldown in ms (0 = allowed). */
export function cooldownLeft(last: number | null, now = Date.now()) {
  if (!last || Number.isNaN(last)) return 0;
  return Math.max(0, BOOKING_COOLDOWN_MS - (now - last));
}

export function readLastBooking(): number | null {
  try { const v = localStorage.getItem(BOOKING_TS_KEY); return v ? Number(v) : null; } catch { return null; }
}
export function markBooking() {
  try { localStorage.setItem(BOOKING_TS_KEY, String(Date.now())); } catch { /* ignore */ }
}
