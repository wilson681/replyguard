import { DEFAULT_TIMEZONE } from "@/lib/constants";

export interface ZonedDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export function formatWaitingTime(
  since: string | Date | null,
  now: Date = new Date(),
): string {
  if (!since) return "—";
  const start = typeof since === "string" ? new Date(since) : since;
  const minutes = Math.max(0, Math.floor((now.getTime() - start.getTime()) / 60_000));

  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${String(remainder).padStart(2, "0")}m` : `${hours}h`;
}

export function waitUrgency(since: string | Date | null, now = new Date()) {
  if (!since) return "normal" as const;
  const start = typeof since === "string" ? new Date(since) : since;
  const minutes = (now.getTime() - start.getTime()) / 60_000;
  if (minutes >= 180) return "high" as const;
  if (minutes >= 60) return "attention" as const;
  return "normal" as const;
}

export function getZonedParts(date: Date, timezone = DEFAULT_TIMEZONE) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return {
    weekday: parts.weekday,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function getZonedDateTimeParts(
  date: Date,
  timezone = DEFAULT_TIMEZONE,
): ZonedDateTimeParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
  };
}

function timezoneOffsetMilliseconds(date: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );
  const representedAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  return representedAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function zonedDateTimeToDate(
  parts: ZonedDateTimeParts,
  timezone = DEFAULT_TIMEZONE,
) {
  const utcGuess = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
  );
  let offset = timezoneOffsetMilliseconds(new Date(utcGuess), timezone);
  let result = new Date(utcGuess - offset);
  const resolvedOffset = timezoneOffsetMilliseconds(result, timezone);
  if (resolvedOffset !== offset) {
    offset = resolvedOffset;
    result = new Date(utcGuess - offset);
  }
  return result;
}

function clockToMinutes(clock: string) {
  const [hours = "0", minutes = "0"] = clock.split(":");
  return Number(hours) * 60 + Number(minutes);
}

export function isWithinWorkingHours(
  date: Date,
  settings: {
    work_start: string;
    work_end: string;
    timezone: string;
    weekend_enabled: boolean;
  },
) {
  const zoned = getZonedParts(date, settings.timezone);
  if (!settings.weekend_enabled && ["Sat", "Sun"].includes(zoned.weekday)) {
    return false;
  }

  const start = clockToMinutes(settings.work_start);
  const end = clockToMinutes(settings.work_end);
  if (start === end) return true;
  if (start < end) return zoned.minutes >= start && zoned.minutes < end;
  return zoned.minutes >= start || zoned.minutes < end;
}

export function startOfTodayIso(now: Date, timezone = DEFAULT_TIMEZONE) {
  const formatted = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const offsetParts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  }).formatToParts(now);
  const offset = offsetParts.find((part) => part.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${formatted}T00:00:00${offset}`).toISOString();
}

export function tomorrowMorning(
  now = new Date(),
  timezone = DEFAULT_TIMEZONE,
  hour = 9,
) {
  const local = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = Object.fromEntries(local.map((part) => [part.type, part.value]));
  const localNoon = new Date(`${value.year}-${value.month}-${value.day}T12:00:00Z`);
  localNoon.setUTCDate(localNoon.getUTCDate() + 1);
  const nextDate = localNoon.toISOString().slice(0, 10);
  const offsetParts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "longOffset",
  }).formatToParts(localNoon);
  const offset = offsetParts.find((part) => part.type === "timeZoneName")?.value.replace("GMT", "") || "+00:00";
  return new Date(`${nextDate}T${String(hour).padStart(2, "0")}:00:00${offset}`);
}
