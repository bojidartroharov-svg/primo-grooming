import { describe, it, expect } from "vitest";
import { buildIcs, foldLine, googleCalendarUrl } from "@/lib/calendar";

const booking = {
  start: new Date("2026-12-18T08:00:00Z"), minutes: 30, shop: "Gentlemen's Barber Sofia",
  service: "Мъжко подстригване", barber: "Георги Петров", address: "бул. Витоша 1, София", url: "https://primo.bg/book/gentlemen",
};

describe("calendar file", () => {
  const ics = buildIcs(booking, new Date("2026-12-17T17:00:00Z"));
  it("has the event time in UTC and the right length", () => {
    expect(ics).toContain("DTSTART:20261218T080000Z");
    expect(ics).toContain("DTEND:20261218T083000Z");
  });
  it("reminds a day before and an hour before", () => {
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("TRIGGER:-PT1H");
  });
  it("escapes commas in the address", () => expect(ics).toContain("LOCATION:бул. Витоша 1\\, София"));
  it("uses CRLF and keeps every line within 75 bytes", () => {
    for (const line of ics.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("folds long Cyrillic lines without breaking letters", () => {
    const folded = foldLine("SUMMARY:" + "я".repeat(80));
    expect(folded.replace(/\r\n /g, "")).toBe("SUMMARY:" + "я".repeat(80));
  });
  it("builds a Google Calendar link", () => {
    expect(googleCalendarUrl(booking)).toContain("dates=20261218T080000Z%2F20261218T083000Z");
  });
});
