import { it, expect } from "vitest";
import { sourcePublicationTime, sourceDateRejection } from "./rss-dates";
it("accepts genuine publications four to seven days old without replacing their source dates", () => {
  const now = Date.parse("2026-11-18T12:00:00Z");
  for (const days of [4, 5, 6, 7]) {
    const original = now - days * 86400000;
    expect(sourceDateRejection(original, now)).toBeNull();
    expect(sourcePublicationTime(new Date(original).toISOString())).toBe(original);
  }
  expect(sourceDateRejection(now - 7 * 86400000 - 1, now)).toBe("older_than_window");
});
it("distinguishes future and missing dates instead of labeling every rejection invalid", () => {
  const now = Date.parse("2026-11-18T12:00:00Z");
  expect(sourceDateRejection(now + 300001, now)).toBe("future_date");
  expect(sourceDateRejection(Number.NaN, now)).toBe("missing_or_invalid_date");
});
it("uses a real article publication timestamp when the feed date is malformed", () => {
  const date = "2026-11-14T12:00:00Z";
  expect(sourcePublicationTime("invalid date", date)).toBe(Date.parse(date));
  expect(sourcePublicationTime("", date)).toBe(Date.parse(date));
  expect(sourcePublicationTime("invalid", "")).toBeNaN();
});
