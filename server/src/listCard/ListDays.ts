import { wallClock } from "../firstRun/FirstRunTimes.js";
import type { ListRow } from "./ListPayload.js";

/**
 * The list, laid out the way a person reads a day planner: what is next,
 * then the rest under the day each falls on. Pure: rows and a clock in,
 * sections out, the same in the page and in a test.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY_MS = 86_400_000;

/** `today` · `tomorrow` · a date, `YYYY-MM-DD`. */
export type DayKey = string;

export type DaySection = {
  readonly day: DayKey;
  /** Days from today on the person's own clock; negative for the past. */
  readonly daysAway: number;
  readonly rows: readonly ListRow[];
};

/** A date as a count of days, so two of them subtract. */
function dayNumber(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / DAY_MS);
}

/** How many days from today a wall-clock time falls, on the clock of `zone`. */
export function daysAway(
  dueLocal: string,
  zone: string,
  nowMs: number,
): number {
  const today = wallClock(zone, nowMs).slice(0, 10);
  return dayNumber(dueLocal.slice(0, 10)) - dayNumber(today);
}

/** The rows under the day each falls on, in the order they were given. */
export function byDay(
  rows: readonly ListRow[],
  zone: string,
  nowMs: number,
): readonly DaySection[] {
  const sections: { day: DayKey; daysAway: number; rows: ListRow[] }[] = [];
  for (const row of rows) {
    const day = row.dueLocal.slice(0, 10);
    const last = sections.at(-1);
    if (last?.day === day) last.rows.push(row);
    else
      sections.push({
        day,
        daysAway: daysAway(row.dueLocal, zone, nowMs),
        rows: [row],
      });
  }
  return sections;
}

/** How far off a reminder is, in the units a glance takes in. */
export type Countdown =
  | { readonly unit: "now" }
  | { readonly unit: "minutes" | "hours"; readonly count: number }
  | {
      readonly unit: "hours_minutes";
      readonly hours: number;
      readonly minutes: number;
    };

/** A row counts down only when it is this close: further off, its day and time say it better. */
export const ROW_COUNTDOWN_WITHIN_MS = 6 * HOUR;

/**
 * The countdown for a reminder due within `withinMs` (a day unless said), or
 * nothing for one further off: past that the date says it better than a
 * number of hours.
 */
export function countdown(
  dueAtMs: number | undefined,
  nowMs: number,
  withinMs: number = DAY_MS,
): Countdown | undefined {
  if (!dueAtMs) return undefined;
  const left = dueAtMs - nowMs;
  if (left >= withinMs) return undefined;
  if (left < MINUTE) return { unit: "now" };
  if (left < HOUR) return { unit: "minutes", count: Math.floor(left / MINUTE) };
  const hours = Math.floor(left / HOUR);
  const minutes = Math.floor((left % HOUR) / MINUTE);
  // Past three hours the minutes are noise.
  if (hours >= 3 || minutes === 0) return { unit: "hours", count: hours };
  return { unit: "hours_minutes", hours, minutes };
}

/** "3:16 PM": the clock of a wall-clock time, in the person's language. */
export function clockOf(dueLocal: string, locale: string): string {
  const [date, time] = dueLocal.split("T");
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(Date.UTC(year, month - 1, day, hour, minute));
}

/** "Fri, Dec 26": a day that is neither today nor tomorrow. */
export function dateOf(day: string, locale: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(Date.UTC(year, month - 1, date));
}
