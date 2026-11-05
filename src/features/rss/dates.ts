export interface SourceDate {
  reported: string | null;
  utc: string | null;
  offsetMinutes: number | null;
  status: "valid" | "missing" | "invalid" | "timezone_missing";
}
// Never let Date.parse infer the host's timezone or repair impossible calendar dates.
export function normalizeSourceDate(input: string): SourceDate {
  const reported =
    input
      .normalize("NFC")
      .replace(/[\p{Cc}\p{Cf}]/gu, " ")
      .trim()
      .slice(0, 128) || null;
  const unknown = (status: SourceDate["status"]): SourceDate => ({
    reported,
    utc: null,
    offsetMinutes: null,
    status,
  });
  if (!reported) return unknown("missing");
  let year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
    zone: string;
  let millis = 0;
  const iso = reported.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})$/i,
  );
  const rfc = reported.match(
    /^(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),?\s+)?(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?\s+(GMT|UTC|UT|Z|[+-]\d{4})$/i,
  );
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
    hour = Number(iso[4]);
    minute = Number(iso[5]);
    second = Number(iso[6] ?? 0);
    millis = Number((iso[7] ?? "").padEnd(3, "0"));
    zone = iso[8]!;
  } else if (rfc) {
    day = Number(rfc[1]);
    month =
      ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
        rfc[2]!.toLowerCase(),
      ) + 1;
    year = Number(rfc[3]);
    hour = Number(rfc[4]);
    minute = Number(rfc[5]);
    second = Number(rfc[6] ?? 0);
    zone = rfc[7]!;
  } else
    return unknown(
      /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.test(reported)
        ? "timezone_missing"
        : "invalid",
    );
  const stamp = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millis));
  if (
    year < 1900 ||
    year > 9999 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    stamp.getUTCFullYear() !== year ||
    stamp.getUTCMonth() !== month - 1 ||
    stamp.getUTCDate() !== day
  )
    return unknown("invalid");
  let offset = 0;
  if (/^[+-]/.test(zone)) {
    const digits = zone.slice(1).replace(":", "");
    const h = Number(digits.slice(0, 2)),
      m = Number(digits.slice(2));
    if (h > 14 || m > 59 || (h === 14 && m !== 0)) return unknown("invalid");
    offset = (h * 60 + m) * (zone[0] === "-" ? -1 : 1);
    // RFC 3339 -00:00 and RFC 2822 -0000 mean the local offset is unknown.
    if (zone[0] === "-" && offset === 0) return unknown("timezone_missing");
  }
  return {
    reported,
    utc: new Date(stamp.getTime() - offset * 60000).toISOString(),
    offsetMinutes: offset,
    status: "valid",
  };
}
