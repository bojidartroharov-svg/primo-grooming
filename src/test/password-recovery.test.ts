import { describe, expect, it } from "vitest";
import { isRecoveryHash, passwordRecoveryError } from "@/lib/password-recovery";
import { linkErrorInHash } from "@/lib/password-recovery";

describe("salon password recovery", () => {
  it("accepts only a recovery hash without provider errors", () => {
    expect(isRecoveryHash("#type=recovery&access_token=test")).toBe(true);
    expect(isRecoveryHash("#type=signup")).toBe(false);
    expect(isRecoveryHash("")).toBe(false);
    expect(isRecoveryHash("#type=recovery&error_code=otp_expired")).toBe(false);
  });
  it("requires at least eight characters", () => {
    expect(passwordRecoveryError("1234567", "1234567")).toBe("Паролата трябва да е поне 8 символа.");
    expect(passwordRecoveryError("12345678", "12345678")).toBeNull();
  });
  it("requires matching passwords", () => {
    expect(passwordRecoveryError("12345678", "87654321")).toBe("Паролите не съвпадат.");
  });
});
describe("linkErrorInHash", () => {
  it("spots expired or used links", () => {
    expect(linkErrorInHash("#error=access_denied&error_code=otp_expired")).toBe(true);
    expect(linkErrorInHash("#access_token=x&type=recovery")).toBe(false);
  });
});
