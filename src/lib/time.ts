import { AppError } from "./errors.js";

const weekdayMap: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((part) => part.type === type)?.value ?? "";
}

export function getWeekdayAndMinutes(date: Date, timeZone: string): { dayOfWeek: number; minutes: number } {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const weekday = getPart(parts, "weekday");
  const hour = Number(getPart(parts, "hour"));
  const minute = Number(getPart(parts, "minute"));
  const dayOfWeek = weekdayMap[weekday];

  if (dayOfWeek === undefined) {
    throw new AppError(500, `Unable to resolve weekday for timezone ${timeZone}`);
  }

  return {
    dayOfWeek,
    minutes: hour * 60 + minute,
  };
}
