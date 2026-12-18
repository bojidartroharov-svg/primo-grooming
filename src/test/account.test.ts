import { describe, it, expect } from "vitest";
import { splitBookings, displayName, type MyBooking } from "@/lib/account";

const b = (id: string, start: string, status = "confirmed") => ({ id, start_time: start, status } as MyBooking);

describe("my bookings", () => {
  it("puts upcoming confirmed bookings first, soonest first; the rest are past", () => {
    const now = Date.parse("2026-12-18T10:00:00Z");
    const { upcoming, past } = splitBookings([b("late", "2026-12-25T10:00:00Z"), b("soon", "2026-12-19T10:00:00Z"),
      b("old", "2026-12-01T10:00:00Z"), b("canceled", "2026-12-20T10:00:00Z", "canceled")], now);
    expect(upcoming.map((x) => x.id)).toEqual(["soon", "late"]);
    expect(past.map((x) => x.id)).toEqual(["old", "canceled"]);
  });
  it("prefers the saved name, then the Google name, then the email", () => {
    const u = { email: "ivan@x.bg", user_metadata: { full_name: "Иван Петров" } } as never;
    expect(displayName(u, { id: "1", full_name: "Ваньо", phone: null })).toBe("Ваньо");
    expect(displayName(u, null)).toBe("Иван Петров");
    expect(displayName({ email: "ivan@x.bg", user_metadata: {} } as never, null)).toBe("ivan");
  });
});
