import { describe, it, expect } from "vitest";
import { canAddStaff, planOf, yearlyPrice } from "@/lib/plans";

describe("plans", () => {
  it("prices in EUR: 10/20/35 monthly, 100/200/350 yearly", () => {
    expect(["starter", "pro", "premium"].map((p) => planOf(p).monthly)).toEqual([10, 20, 35]);
    expect(["starter", "pro", "premium"].map((p) => yearlyPrice(planOf(p).monthly))).toEqual([100, 200, 350]);
  });
  it("starter allows max 1 barber", () => { expect(canAddStaff("starter", 0)).toBe(true); expect(canAddStaff("starter", 1)).toBe(false); });
  it("pro allows max 5 barbers", () => { expect(canAddStaff("pro", 4)).toBe(true); expect(canAddStaff("pro", 5)).toBe(false); });
  it("premium is unlimited", () => { expect(canAddStaff("premium", 500)).toBe(true); });
});
