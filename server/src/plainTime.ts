/**
 * Times and spans in words a person would say.
 *
 * The API answers in facts: seconds until a reminder is due, a wall-clock
 * `YYYY-MM-DDTHH:MM`, an offset like `-05:00`, an IANA zone name. Every
 * function here turns one of those into the words the model reads back, and
 * answers nothing (undefined) for a fact it cannot read, so a sentence is
 * never built on a guess.
 */

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Past two weeks the hours stop mattering: "in 45 days". */
const DAYS_ONLY_FROM = 14 * DAY;

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/**
 * "in 6 days 17 hours", from the seconds between now and the due time. The
 * two largest units, rounded down, with an empty second unit left out.
 */
export function plainIn(seconds: unknown): string | undefined {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) {
    return undefined;
  }
  if (seconds < MINUTE) return "in less than a minute";
  const days = Math.floor(seconds / DAY);
  const hours = Math.floor((seconds % DAY) / HOUR);
  const minutes = Math.floor((seconds % HOUR) / MINUTE);
  const parts =
    seconds >= DAYS_ONLY_FROM
      ? [count(days, "day")]
      : days > 0
        ? [count(days, "day"), hours > 0 ? count(hours, "hour") : ""]
        : hours > 0
          ? [count(hours, "hour"), minutes > 0 ? count(minutes, "minute") : ""]
          : [count(minutes, "minute")];
  return `in ${parts.filter(Boolean).join(" ")}`;
}

type WallClock = {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly weekday: number;
};

/** Reads `YYYY-MM-DDTHH:MM`, and only a date and time that exist. */
function wallClock(value: unknown): WallClock | undefined {
  if (typeof value !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const at = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const real =
    at.getUTCFullYear() === year &&
    at.getUTCMonth() === month - 1 &&
    at.getUTCDate() === day &&
    at.getUTCHours() === hour &&
    at.getUTCMinutes() === minute;
  return real
    ? { year, month, day, hour, minute, weekday: at.getUTCDay() }
    : undefined;
}

function clock({ hour, minute }: WallClock): string {
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

/** "3:42 pm", from `2026-12-06T15:42`. */
export function plainClock(local: unknown): string | undefined {
  const at = wallClock(local);
  return at ? clock(at) : undefined;
}

/** "Sunday 6 December", from `2026-12-06T15:42`. */
export function plainDay(local: unknown): string | undefined {
  const at = wallClock(local);
  return at
    ? `${DAYS[at.weekday]} ${at.day} ${MONTHS[at.month - 1]}`
    : undefined;
}

/** "Friday 11 December 2026 at 9:00 am", from `2026-12-11T09:00`. */
export function plainMoment(local: unknown): string | undefined {
  const at = wallClock(local);
  return at
    ? `${DAYS[at.weekday]} ${at.day} ${MONTHS[at.month - 1]} ${at.year} at ${clock(at)}`
    : undefined;
}

/** "1 March 2027", from `2027-03-01`. */
export function plainDate(date: unknown): string | undefined {
  if (typeof date !== "string") return undefined;
  const at = wallClock(`${date}T00:00`);
  return at ? `${at.day} ${MONTHS[at.month - 1]} ${at.year}` : undefined;
}

/** "UTC−5", "UTC+5:30" or "UTC", from `-05:00`, `+05:30` or `+00:00`. */
export function plainOffset(offset: unknown): string | undefined {
  if (typeof offset !== "string") return undefined;
  const match = /^([+-])(\d{2}):(\d{2})$/.exec(offset);
  if (!match) return undefined;
  const [, sign, hours, minutes] = match;
  if (hours === "00" && minutes === "00") return "UTC";
  const tail = minutes === "00" ? "" : `:${minutes}`;
  return `UTC${sign === "-" ? "−" : "+"}${Number(hours)}${tail}`;
}

/** "Buenos Aires", from `America/Argentina/Buenos_Aires`: the place a person recognises. */
export function plainZone(timeZone: unknown): string | undefined {
  if (typeof timeZone !== "string" || !timeZone.trim()) return undefined;
  const place = timeZone.trim().split("/").pop() ?? "";
  return place.replaceAll("_", " ") || undefined;
}

/** "Bogota (UTC−5)": the place, and its offset when the API gave one. */
export function plainZoneWithOffset(
  timeZone: unknown,
  offset: unknown,
): string | undefined {
  const place = plainZone(timeZone);
  if (!place) return undefined;
  const utc = plainOffset(offset);
  return utc && utc !== place ? `${place} (${utc})` : place;
}

/** "1 January", the first day of the month after `2026-12`: when a monthly allowance starts again. */
export function plainNextMonthStart(month: unknown): string | undefined {
  if (typeof month !== "string") return undefined;
  const match = /^(\d{4})-(\d{2})$/.exec(month);
  if (!match) return undefined;
  const index = Number(match[2]);
  if (index < 1 || index > 12) return undefined;
  return `1 ${MONTHS[index % 12]}`;
}
