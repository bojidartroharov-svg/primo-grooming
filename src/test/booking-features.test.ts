import { describe, it, expect } from "vitest";
import { buildAnySlots, nextDays, openStatus, DEFAULT_WEEK } from "@/lib/slots";

const day = { active: true, open_time: "10:00", close_time: "12:00" };

describe("any barber", () => {
  it("a time is free when at least one barber is free, least busy first", () => {
    const slots = buildAnySlots(
      [
        { id: "a", day, busy: [{ start: 600, end: 630 }, { start: 690, end: 720 }] },
        { id: "b", day, busy: [{ start: 630, end: 660 }] },
      ],
      30,
    );
    const at = (t: string) => slots.find((s) => s.time === t)!;
    expect(at("10:00")).toEqual({ time: "10:00", available: true, staffIds: ["b"] });
    expect(at("10:30")).toEqual({ time: "10:30", available: true, staffIds: ["a"] });
    expect(at("11:00").staffIds).toEqual(["b", "a"]);
  });
  it("a time is taken only when every barber is busy", () => {
    const busy = [{ start: 600, end: 630 }];
    const slots = buildAnySlots([{ id: "a", day, busy }, { id: "b", day, busy }], 30);
    expect(slots.find((s) => s.time === "10:00")?.available).toBe(false);
  });
  it("ignores barbers who are off that day", () => {
    const slots = buildAnySlots([{ id: "a", day: { ...day, active: false }, busy: [] }, { id: "b", day, busy: [] }], 30);
    expect(slots.every((s) => s.staffIds.join() === "b")).toBe(true);
  });
});

describe("opening status (Sofia time)", () => {
  // 2026-12-17 is a Thursday; Sofia = UTC+2 in December.
  it("open now", () => expect(openStatus(DEFAULT_WEEK, new Date("2026-12-17T10:00:00Z"))).toEqual({ open: true, text: "Отворено до 19:00" }));
  it("before opening", () => expect(openStatus(DEFAULT_WEEK, new Date("2026-12-17T05:00:00Z")).text).toBe("Затворено · отваря в 09:00"));
  it("after closing", () => expect(openStatus(DEFAULT_WEEK, new Date("2026-12-17T18:30:00Z")).text).toBe("Затворено · отваря утре в 09:00"));
  it("Saturday evening skips closed Sunday", () =>
    expect(openStatus(DEFAULT_WEEK, new Date("2026-12-19T16:00:00Z")).text).toBe("Затворено · отваря в понеделник в 09:00"));
});

describe("date strip", () => {
  it("starts with today and tomorrow, then weekday names", () => {
    const d = nextDays("2026-12-17", 4);
    expect(d.map((x) => x.label)).toEqual(["Днес", "Утре", "Сб", "Нд"]);
    expect(d[3]).toMatchObject({ date: "2026-12-20", weekday: 0, day: 20 });
  });
  it("crosses month ends", () => expect(nextDays("2026-12-31", 2)[1]!.date).toBe("2027-01-01"));
});
