import { describe, it, expect } from "vitest";
const PHONE_RE = /^(\+359|0)8[7-9]\d{7}$/;
describe("bulgarian phone", () => {
  it("accepts 0888123456", () => expect(PHONE_RE.test("0888123456")).toBe(true));
  it("accepts +359888123456", () => expect(PHONE_RE.test("+359888123456")).toBe(true));
  it("rejects 0868123456", () => expect(PHONE_RE.test("0868123456")).toBe(false));
  it("rejects short 088812345", () => expect(PHONE_RE.test("088812345")).toBe(false));
});
