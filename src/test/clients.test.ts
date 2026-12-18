import { describe, it, expect } from "vitest";
import { phoneKey, summarizeClients, type ClientVisit } from "@/lib/clients";

const v = (phone: string, status: string, start: string) => ({ client_phone: phone, status, start_time: start, services: null, staff: null } as ClientVisit);

describe("client history", () => {
  it("treats +359 and 0 numbers as the same client", () => {
    expect(phoneKey("+359 888 123 456")).toBe(phoneKey("0888123456"));
  });
  it("counts visits, no-shows and cancellations before now", () => {
    const now = Date.parse("2026-12-18T12:00:00Z");
    const m = summarizeClients([
      v("0888123456", "completed", "2026-11-01T10:00:00Z"),
      v("+359888123456", "completed", "2026-12-01T10:00:00Z"),
      v("0888123456", "no_show", "2026-12-10T10:00:00Z"),
      v("0888123456", "canceled", "2026-12-12T10:00:00Z"),
      v("0888123456", "confirmed", "2026-12-20T10:00:00Z"),
    ], now);
    const s = m.get("888123456")!;
    expect([s.visits, s.noShows, s.canceled]).toEqual([2, 1, 1]);
    expect(s.lastVisit).toBe("2026-12-01T10:00:00Z");
    expect(s.history).toHaveLength(4);
  });
  it("ignores bookings without a phone", () => {
    expect(summarizeClients([v("", "completed", "2026-01-01T00:00:00Z")]).size).toBe(0);
  });
});
