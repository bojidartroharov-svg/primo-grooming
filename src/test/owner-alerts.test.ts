import { describe, it, expect } from "vitest";
import { newBookingMessage, newIds } from "@/lib/owner-alerts";

describe("owner alerts", () => {
  it("describes the booking in Sofia time", () => {
    expect(newBookingMessage({ client_name: "Иван Петров", start_time: "2026-12-19T08:30:00Z", services: { name: "Мъжко подстригване" }, staff: { name: "Георги" } }))
      .toEqual({ title: "Нова резервация", body: "Иван Петров · 19.12 в 10:30 · Мъжко подстригване при Георги" });
  });
  it("finds bookings that appeared since the last refresh", () => {
    expect(newIds([{ id: 1 }, { id: 2 }], [{ id: 1 }, { id: 2 }, { id: 3 }])).toEqual([{ id: 3 }]);
    expect(newIds(undefined, [{ id: 1 }])).toEqual([]);
  });
});
