import { describe, expect, it } from "vitest";
import { describeRepeat, nextDates, shortDate } from "@/lib/recurring";

describe("recurring bookings", () => {
  it("lists the next dates a week or two apart, across months and years", () => {
    expect(nextDates("2026-12-26", 1, 3)).toEqual(["2026-12-26", "2027-01-02", "2027-01-09"]);
    expect(nextDates("2026-12-26", 2, 3)).toEqual(["2026-12-26", "2027-01-09", "2027-01-23"]);
    expect(nextDates("2026-12-26", 0, 3)).toEqual(["2026-12-26"]);
  });
  it("describes the series in Bulgarian", () => {
    expect(describeRepeat("2026-12-26", "11:00", 1)).toBe("всяка събота в 11:00");
    expect(describeRepeat("2026-12-21", "09:30", 2)).toBe("през понеделник в 09:30");
    expect(describeRepeat("2026-12-26", "11:00", 0)).toBe("");
  });
  it("formats short dates", () => {
    expect(shortDate("2027-01-09")).toBe("09.01");
  });
});
