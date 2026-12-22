import { describe, expect, it } from "vitest";
import { buildReport, monthLabel, monthRange, shiftMonth, type ReportRow } from "@/lib/report";
import { freedSlotMessage, smsLink } from "@/lib/waitlist";

const row = (
  start_time: string,
  status: string,
  phone: string,
  service: string,
  price: number,
  staff = "Ники",
): ReportRow => ({
  start_time,
  status,
  client_phone: phone,
  services: { name: service, price_bgn: price },
  staff: { name: staff },
});

describe("monthly report", () => {
  const now = Date.parse("2026-12-20T12:00:00Z");
  const rows = [
    row("2026-12-05T09:00:00Z", "completed", "0888111111", "Подстригване", 15), // Sat 11:00 Sofia
    row("2026-12-05T10:00:00Z", "completed", "+359888222222", "Брада", 10, "Иван"),
    row("2026-12-12T09:00:00Z", "completed", "0888111111", "Подстригване", 15),
    row("2026-12-13T09:00:00Z", "no_show", "0888333333", "Подстригване", 15),
    row("2026-12-14T09:00:00Z", "canceled", "0888444444", "Подстригване", 15),
    row("2026-12-28T09:00:00Z", "confirmed", "0888555555", "Боя", 40),
  ];
  const r = buildReport(rows, new Set(["888111111"]), now);
  it("adds up money and visits", () => {
    expect(r.revenue).toBe(40);
    expect(r.visits).toBe(3);
    expect(r.expected).toBe(40);
    expect(r.avgTicket).toBeCloseTo(13.33, 1);
    expect(r.canceled).toBe(1);
    expect(r.booked).toBe(5);
  });
  it("counts clients, new clients and no-shows", () => {
    expect(r.clients).toBe(2);
    expect(r.newClients).toBe(1);
    expect(r.noShows).toBe(1);
    expect(r.noShowRate).toBe(25); // 1 of 4 past bookings
  });
  it("ranks services and staff, finds the busy day and hour", () => {
    expect(r.topServices[0]).toEqual({ name: "Подстригване", count: 2, revenue: 30 });
    expect(r.byStaff[0]?.name).toBe("Ники");
    expect(r.byWeekday[6]).toBe(3); // Saturdays
    expect(r.busiestHour).toBe(11);
  });
  it("handles months", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(monthLabel("2026-12")).toBe("декември 2026");
    expect(monthRange("2026-12").start).toBe("2026-11-30T22:00:00.000Z");
  });
});

describe("waitlist messages", () => {
  it("writes the freed-slot SMS", () => {
    const m = freedSlotMessage("Студио Лира", "2026-12-27", ["14:00"], "https://x/book/s");
    expect(m).toContain("27.12 в 14:00");
    expect(smsLink("0888111111", "Здравей & ела")).toBe(
      "sms:0888111111?&body=%D0%97%D0%B4%D1%80%D0%B0%D0%B2%D0%B5%D0%B9%20%26%20%D0%B5%D0%BB%D0%B0",
    );
  });
});
