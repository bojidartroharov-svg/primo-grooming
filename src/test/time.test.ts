import { describe, it, expect } from "vitest";
import { sofiaDayRange, sofiaParts, sofiaTime, sofiaToUtc, todaySofia, weekdayOf } from "@/lib/time";

describe("Sofia time", () => {
  it("winter: Sofia is UTC+2", () => {
    expect(sofiaToUtc("2026-12-17", "10:00")).toBe("2026-12-17T08:00:00.000Z");
  });
  it("summer: Sofia is UTC+3", () => {
    expect(sofiaToUtc("2026-07-01", "10:00")).toBe("2026-07-01T07:00:00.000Z");
  });
  it("round-trips a booking time", () => {
    const iso = sofiaToUtc("2026-03-30", "18:30");
    expect(sofiaTime(iso)).toBe("18:30");
    expect(sofiaParts(iso).date).toBe("2026-03-30");
  });
  it("day range covers the Sofia day, not the UTC day", () => {
    expect(sofiaDayRange("2026-12-17")).toEqual({ start: "2026-12-16T22:00:00.000Z", end: "2026-12-17T22:00:00.000Z" });
  });
  it("today is the Sofia date even late in the UTC evening", () => {
    expect(todaySofia(new Date("2026-12-17T23:30:00Z"))).toBe("2026-12-18");
  });
  it("weekday does not depend on the device time zone", () => {
    expect(weekdayOf("2026-12-20")).toBe(0);
    expect(weekdayOf("2026-12-19")).toBe(6);
  });
});
