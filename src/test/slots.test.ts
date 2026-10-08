import { describe, it, expect } from "vitest";
import { buildSlots, isWorkingDay, dayScheduleFor, DEFAULT_WEEK } from "@/lib/slots";

describe("time slots", () => {
  it("generates slots between opening and closing time", () => {
    const s = buildSlots({ open: "09:00", close: "19:00", interval: 30, duration: 30, busy: [] });
    expect(s[0]?.time).toBe("09:00");
    expect(s.at(-1)?.time).toBe("18:30");
  });
  it("blocks slots overlapping a booking, using service duration", () => {
    // booking 10:00-10:45; a 30-min service at 09:30 ends 10:00 -> free; 10:30 overlaps
    const s = buildSlots({ open: "09:00", close: "12:00", interval: 30, duration: 30, busy: [{ start: 600, end: 645 }] });
    const get = (t: string) => s.find((x) => x.time === t)?.available;
    expect(get("09:30")).toBe(true);
    expect(get("10:00")).toBe(false);
    expect(get("10:30")).toBe(false);
    expect(get("11:00")).toBe(true);
  });
  it("a 45-min service cannot start where it would run into a booking", () => {
    const s = buildSlots({ open: "09:00", close: "12:00", interval: 30, duration: 45, busy: [{ start: 600, end: 630 }] });
    expect(s.find((x) => x.time === "09:30")?.available).toBe(false);
  });
  it("sunday is a day off with working days 1-6", () => {
    expect(isWorkingDay("2026-10-11", [1, 2, 3, 4, 5, 6])).toBe(false);
    expect(isWorkingDay("2026-10-12", [1, 2, 3, 4, 5, 6])).toBe(true);
  });
});

describe("per-day schedule", () => {
  const week = { ...DEFAULT_WEEK, "6": { active: true, open_time: "10:00", close_time: "16:00" } };
  it("saturday uses its own hours", () => {
    const d = dayScheduleFor("2026-10-10", week);
    expect(d.open_time).toBe("10:00");
    expect(d.close_time).toBe("16:00");
  });
  it("sunday closed by default", () => expect(dayScheduleFor("2026-10-11", week).active).toBe(false));
});

import { buildFixedSlots } from "@/lib/slots";
describe("exact shop-defined slots", () => {
  it("offers only the chosen times, sorted", () => {
    const s = buildFixedSlots({ times: ["14:00", "09:00", "11:30"], duration: 30, busy: [] });
    expect(s.map((x) => x.time)).toEqual(["09:00", "11:30", "14:00"]);
  });
  it("blocks a chosen time that clashes with a booking", () => {
    const s = buildFixedSlots({ times: ["09:00", "10:00"], duration: 45, busy: [{ start: 600, end: 630 }] });
    expect(s.find((x) => x.time === "10:00")?.available).toBe(false);
    expect(s.find((x) => x.time === "09:00")?.available).toBe(true);
  });
});

import { isOpenNow } from "@/lib/slots";
describe("isOpenNow", () => {
  const week = { "4": { active: true, open_time: "09:00", close_time: "19:00" }, "0": { active: false, open_time: "09:00", close_time: "19:00" } };
  it("open Thursday 10:00, closed 19:00 and Sunday", () => {
    expect(isOpenNow(week, new Date(2026, 9, 8, 10, 0))).toBe(true);
    expect(isOpenNow(week, new Date(2026, 9, 8, 19, 0))).toBe(false);
    expect(isOpenNow(week, new Date(2026, 9, 11, 10, 0))).toBe(false);
  });
});
