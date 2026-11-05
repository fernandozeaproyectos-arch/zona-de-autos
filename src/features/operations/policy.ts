import { z } from "zod";
const clock = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const settingsSchema = z
  .object({
    timezone: z.enum(["America/Bogota", "America/Mexico_City"]),
    dailyPublicationLimit: z.number().int().min(0).max(200),
    publicationBatchSize: z.number().int().min(1).max(40),
    dailyRssAttempts: z.number().int().min(0).max(100000),
    rssJobsPerTick: z.number().int().min(1).max(20),
    pollIntervalSeconds: z.number().int().min(60).max(3600),
    publicationMaxAttempts: z.number().int().min(1).max(5),
    windowStart: clock,
    windowEnd: clock,
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    dailyBudgetMicros: z.number().int().min(0).max(1000000000000),
    feedErrorAlertAfter: z.number().int().min(1).max(10),
    staleFeedHours: z.number().int().min(1).max(168),
  })
  .strict()
  .superRefine((s, c) => {
    if (new Set(s.weekdays).size !== s.weekdays.length)
      c.addIssue({ code: z.ZodIssueCode.custom, message: "No repitas días de la semana." });
  });
export type Settings = z.infer<typeof settingsSchema>;
export function localClock(now: Date, timezone: Settings["timezone"]) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const p = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: `${p("year")}-${p("month")}-${p("day")}`,
    weekday: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p("weekday")) + 1,
    minute: Number(p("hour")) * 60 + Number(p("minute")),
  };
}
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
export function inWindow(now: Date, settings: Settings): boolean {
  const local = localClock(now, settings.timezone),
    start = minutes(settings.windowStart),
    end = minutes(settings.windowEnd);
  if (start === end) return settings.weekdays.includes(local.weekday);
  if (start < end)
    return settings.weekdays.includes(local.weekday) && local.minute >= start && local.minute < end;
  const weekday =
    local.minute < end ? (local.weekday === 1 ? 7 : local.weekday - 1) : local.weekday;
  return settings.weekdays.includes(weekday) && (local.minute >= start || local.minute < end);
}
export function publicationBackoff(attempt: number) {
  return Math.min(3600, 30 * 2 ** Math.max(0, attempt - 1));
}
