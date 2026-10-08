import { describe, it, expect } from "vitest";
import { clean, cooldownLeft, isBot } from "@/lib/antispam";

describe("antispam", () => {
  it("rejects filled honeypot", () => { expect(isBot("http://spam")).toBe(true); expect(isBot("")).toBe(false); });
  it("blocks a second booking within 30s", () => {
    expect(cooldownLeft(1000, 1000 + 10_000)).toBe(20_000);
    expect(cooldownLeft(1000, 1000 + 30_000)).toBe(0);
  });
  it("trims and caps names at 100 chars", () => {
    expect(clean("  Иван  ")).toBe("Иван");
    expect(clean("a".repeat(150)).length).toBe(100);
  });
});
