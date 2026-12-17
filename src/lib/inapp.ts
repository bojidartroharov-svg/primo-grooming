// Instagram, Facebook, TikTok… open links in their own built-in browser. On iPhone that browser
// can't add events to the Calendar or install the app, so we send the client to Safari / Chrome.

export type InApp = { app: string; ios: boolean; android: boolean } | null;

const APPS: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/FBAN|FBAV|FB_IAB|FBIOS/i, "Facebook"],
  [/Messenger|MessengerForiOS/i, "Messenger"],
  [/musical_ly|Bytedance|TikTok/i, "TikTok"],
  [/Snapchat/i, "Snapchat"],
  [/\bLine\//i, "LINE"],
  [/Viber/i, "Viber"],
];

export function detectInApp(ua: string): InApp {
  const hit = APPS.find(([re]) => re.test(ua));
  if (!hit) return null;
  return { app: hit[1], ios: /iPhone|iPad|iPod/i.test(ua), android: /Android/i.test(ua) };
}

/** A link that leaves the in-app browser: Safari on iPhone (iOS 17+), Chrome on Android. */
export function externalBrowserUrl(absoluteUrl: string, inApp: NonNullable<InApp>) {
  const u = new URL(absoluteUrl);
  if (inApp.ios) return `x-safari-${u.protocol.replace(":", "")}://${u.host}${u.pathname}${u.search}${u.hash}`;
  if (inApp.android) return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(absoluteUrl)};end`;
  return absoluteUrl;
}
