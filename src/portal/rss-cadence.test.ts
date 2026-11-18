import { it, expect } from "vitest";
import { rssPublicationWindow, rssCronExpression } from "./rss-cadence";
it("starts a new publication quota at every five-minute boundary", () => {
  const before = rssPublicationWindow(Date.parse("2026-11-18T14:04:59.999Z"));
  const next = rssPublicationWindow(Date.parse("2026-11-18T14:05:00Z"));
  expect(before.end).toBe(next.start);
  expect(next.edition).toBe(before.edition + 1);
  expect(next.end - next.start).toBe(300_000);
  expect(new Date(next.end).toISOString()).toBe("2026-11-18T14:10:00.000Z");
  expect(rssCronExpression).toBe("*/5 * * * *");
});
it("keeps the same quota within a window and rotates across midnight without a time gate", () => {
  const before = rssPublicationWindow(Date.parse("2026-11-18T23:55:00Z"));
  expect(rssPublicationWindow(Date.parse("2026-11-18T23:59:59Z"))).toEqual(before);
  const next = rssPublicationWindow(Date.parse("2026-11-19T00:00:00Z"));
  expect(next.start).toBe(before.end);
});
