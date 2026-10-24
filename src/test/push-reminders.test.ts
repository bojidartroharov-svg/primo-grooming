import { describe, expect, it } from "vitest";
import { dueReminder, initialReminderFlags } from "@/lib/push-reminders";

const H = 3600_000;
const now = Date.parse("2026-10-24T12:00:00Z");
const at = (ms: number) => new Date(now + ms).toISOString();
const sub = (start: number, r24: string | null = null, r1: string | null = null) =>
  ({ start_time: at(start), reminder_24h_sent_at: r24, reminder_1h_sent_at: r1 });

describe("booking reminders", () => {
  it("sends the 24h reminder within 24 hours of the booking", () => {
    expect(dueReminder(sub(23.9 * H), now)).toBe("24h");
    expect(dueReminder(sub(25 * H), now)).toBeNull();
  });
  it("sends the 1h reminder within 1 hour of the booking", () => {
    expect(dueReminder(sub(0.9 * H, "x"), now)).toBe("1h");
    expect(dueReminder(sub(0.9 * H, "x", "x"), now)).toBeNull();
  });
  it("never reminds for past bookings", () => {
    expect(dueReminder(sub(-H), now)).toBeNull();
  });
  it("skips the 24h reminder for bookings made less than a day ahead", () => {
    const f = initialReminderFlags(at(5 * H), now);
    expect(f.reminder_24h_sent_at).not.toBeNull();
    expect(f.reminder_1h_sent_at).toBeNull();
  });
});
