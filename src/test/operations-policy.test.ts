import { describe, it, expect } from "vitest";
import {
  inWindow,
  localClock,
  publicationBackoff,
  settingsSchema,
} from "../features/operations/policy";
const settings = settingsSchema.parse({
  timezone: "America/Bogota",
  dailyPublicationLimit: 40,
  publicationBatchSize: 20,
  dailyRssAttempts: 5000,
  rssJobsPerTick: 5,
  pollIntervalSeconds: 60,
  publicationMaxAttempts: 3,
  windowStart: "00:00",
  windowEnd: "00:00",
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  dailyBudgetMicros: 0,
  feedErrorAlertAfter: 1,
  staleFeedHours: 6,
});
describe("operational clock and bounded scheduling", () => {
  it("counts local days instead of UTC dates", () => {
    expect(localClock(new Date("2026-11-04T02:00:00Z"), settings.timezone)).toMatchObject({
      day: "2026-11-03",
      weekday: 2,
      minute: 1260,
    });
  });
  it("uses start-day permissions across midnight", () => {
    const overnight = { ...settings, windowStart: "22:00", windowEnd: "02:00", weekdays: [1] };
    expect(inWindow(new Date("2026-11-03T06:00:00Z"), overnight)).toBe(true);
    expect(inWindow(new Date("2026-11-03T07:00:00Z"), overnight)).toBe(false);
    expect(inWindow(new Date("2026-11-04T04:00:00Z"), overnight)).toBe(false);
  });
  it("includes opening and excludes closing", () => {
    const window = { ...settings, windowStart: "09:00", windowEnd: "18:00" };
    expect(inWindow(new Date("2026-11-03T14:00:00Z"), window)).toBe(true);
    expect(inWindow(new Date("2026-11-03T23:00:00Z"), window)).toBe(false);
  });
  it("bounds retries and rejects invalid limits without inventing a quota", () => {
    expect(publicationBackoff(1)).toBe(30);
    expect(publicationBackoff(2)).toBe(60);
    expect(publicationBackoff(30)).toBe(3600);
    expect(settingsSchema.safeParse({ ...settings, dailyPublicationLimit: 0 }).success).toBe(true);
    expect(settingsSchema.safeParse({ ...settings, weekdays: [1, 1] }).success).toBe(false);
    expect(settingsSchema.safeParse({ ...settings, dailyBudgetMicros: 0.5 }).success).toBe(false);
  });
});
