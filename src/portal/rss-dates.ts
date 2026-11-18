export const rssLookbackDays = 7;
export const rssLookbackMilliseconds = rssLookbackDays * 24 * 60 * 60 * 1000;
/** Fall back to the article's explicit publication date if the feed date is absent/malformed.
 * Never substitute the fetch time or a modification timestamp for source publication. */
export function sourcePublicationTime(...values: string[]): number {
  for (const value of values) {
    if (!value.trim()) continue;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return Number.NaN;
}
export function sourceDateRejection(date: number, now: number): string | null {
  if (!Number.isFinite(date)) return "missing_or_invalid_date";
  if (date > now + 300_000) return "future_date";
  if (date < now - rssLookbackMilliseconds) return "older_than_window";
  return null;
}
