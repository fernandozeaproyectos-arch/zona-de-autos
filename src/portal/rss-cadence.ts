export const rssIntervalMinutes = 5;
export const rssCronExpression = "*/5 * * * *";
export const rssWindowMilliseconds = rssIntervalMinutes * 60_000;
export function rssPublicationWindow(timestamp: number) {
  const edition = Math.floor(timestamp / rssWindowMilliseconds);
  return {
    start: edition * rssWindowMilliseconds,
    end: (edition + 1) * rssWindowMilliseconds,
    edition,
  };
}
