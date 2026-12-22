import { describe, expect, it } from "vitest";
import { buildPairSlots, secondStart } from "@/lib/pairs";

const day = { active: true, open_time: "09:00", close_time: "12:00" };
const min = (h: number, m = 0) => h * 60 + m;

describe("booking for two", () => {
  it("prefers two specialists at the same time, else one back to back", () => {
    const slots = buildPairSlots(
      [
        { id: "a", day, busy: [] },
        { id: "b", day, busy: [{ start: min(10), end: min(11) }] },
      ],
      30,
    );
    const at9 = slots.find((s) => s.time === "09:00")!;
    expect(at9.plans[0]).toEqual({ kind: "together", staff: ["a", "b"] });
    const at10 = slots.find((s) => s.time === "10:00")!;
    expect(at10.plans).toEqual([{ kind: "back", staff: "a" }]); // b is busy, a does both
    const at1130 = slots.find((s) => s.time === "11:30")!;
    expect(at1130.plans).toEqual([{ kind: "together", staff: ["a", "b"] }]); // too late for back to back, fine together
  });
  it("with a chosen specialist only back-to-back times count", () => {
    const slots = buildPairSlots(
      [
        { id: "a", day, busy: [{ start: min(10), end: min(10, 30) }] },
        { id: "b", day, busy: [] },
      ],
      30,
      -1,
      "a",
    );
    expect(slots.find((s) => s.time === "09:00")?.plans).toEqual([{ kind: "back", staff: "a" }]);
    expect(slots.find((s) => s.time === "09:30")?.available).toBe(false); // 09:30–10:30 hits the 10:00 booking
    expect(slots.every((s) => s.plans.every((p) => p.kind === "back"))).toBe(true);
  });
  it("second person's start", () => {
    expect(secondStart("10:00", { kind: "back", staff: "a" }, 45)).toBe("10:45");
    expect(secondStart("10:00", { kind: "together", staff: ["a", "b"] }, 45)).toBe("10:00");
  });
});
