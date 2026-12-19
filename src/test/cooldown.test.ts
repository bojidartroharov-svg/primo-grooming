import { describe, expect, it } from "vitest";
import { formatCountdown } from "@/lib/cooldown";

describe("formatCountdown", () => {
  it("formats seconds as m:ss", () => {
    expect(formatCountdown(60)).toBe("1:00");
    expect(formatCountdown(45)).toBe("0:45");
    expect(formatCountdown(5)).toBe("0:05");
  });
});
