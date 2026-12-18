import { describe, it, expect, beforeEach } from "vitest";
import { reviewMessage, smsLink } from "@/lib/reviews";
import { demoModeFromUrl, isDemoSlug } from "@/lib/demo";

describe("review request", () => {
  it("greets the client by first name and includes the link", () => {
    expect(reviewMessage("Иван Петров", "https://primo.bg/review/x")).toBe(
      "Здравей, Иван! Благодарим, че беше при нас. Ще ни оцениш ли? Отнема 10 секунди: https://primo.bg/review/x");
  });
  it("builds sms links for iPhone and Android", () => {
    expect(smsLink("0888 123 456", "Hi", true)).toBe("sms:0888123456&body=Hi");
    expect(smsLink("+359888123456", "Здравей", false)).toBe("sms:+359888123456?body=%D0%97%D0%B4%D1%80%D0%B0%D0%B2%D0%B5%D0%B9");
  });
});

describe("demo mode", () => {
  beforeEach(() => localStorage.clear());
  it("recognises demo salons", () => {
    expect(isDemoSlug("demo-center")).toBe(true);
    expect(isDemoSlug("gentlemen")).toBe(false);
  });
  it("turns on with ?demo=1, stays on, and turns off with ?demo=0", () => {
    expect(demoModeFromUrl("")).toBe(false);
    expect(demoModeFromUrl("?demo=1")).toBe(true);
    expect(demoModeFromUrl("")).toBe(true);
    expect(demoModeFromUrl("?demo=0")).toBe(false);
  });
});
