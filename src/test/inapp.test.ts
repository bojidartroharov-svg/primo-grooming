import { describe, it, expect } from "vitest";
import { detectInApp, externalBrowserUrl } from "@/lib/inapp";

const IG_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone15,2; iOS 18_1; bg_BG)";
const FB_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/490.0.0.0;]";
const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

describe("in-app browsers", () => {
  it("detects Instagram on iPhone", () => expect(detectInApp(IG_IOS)).toEqual({ app: "Instagram", ios: true, android: false }));
  it("detects Facebook on Android", () => expect(detectInApp(FB_ANDROID)?.app).toBe("Facebook"));
  it("leaves real Safari alone", () => expect(detectInApp(SAFARI)).toBeNull());
  it("opens Safari from Instagram on iPhone", () => {
    expect(externalBrowserUrl("https://primo.bg/api/public/calendar?shop=a&start=b", detectInApp(IG_IOS)!))
      .toBe("x-safari-https://primo.bg/api/public/calendar?shop=a&start=b");
  });
  it("opens Chrome from Facebook on Android, with a fallback", () => {
    const url = externalBrowserUrl("https://primo.bg/x?y=1", detectInApp(FB_ANDROID)!);
    expect(url).toMatch(/^intent:\/\/primo\.bg\/x\?y=1#Intent;scheme=https;package=com\.android\.chrome;/);
    expect(url).toContain("S.browser_fallback_url=https%3A%2F%2Fprimo.bg%2Fx%3Fy%3D1");
  });
});
