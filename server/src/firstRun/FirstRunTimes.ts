/**
 * A reminder's wall-clock time, said the way the card says it, and whether
 * it has gone by on the person's own clock.
 *
 * A kept reminder has no instant yet: only `YYYY-MM-DDTHH:MM` and, later, a
 * zone. So everything here works on wall clocks. Pure: the same answers in
 * the page and in a test.
 */

const DUE_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const DAY_MS = 86_400_000;

/** Whether the runtime knows the zone by that name. */
export function knownZone(zone: string | undefined): zone is string {
  if (!zone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** The wall clock in `zone` at `nowMs`, as `YYYY-MM-DDTHH:MM`. */
export function wallClock(zone: string, nowMs: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(nowMs));
  const part = (type: string) =>
    parts.find((found) => found.type === type)?.value ?? "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

/** Whether the wall-clock time has gone by in `zone`. */
export function timePassed(
  dueLocal: string,
  zone: string,
  nowMs: number,
): boolean {
  // Both are written the same way, so they order as they read.
  return dueLocal <= wallClock(zone, nowMs);
}

/** A wall-clock time as an instant on a clock that never shifts, to format and count days with. */
function plain(local: string): number | undefined {
  const found = DUE_LOCAL.exec(local);
  if (!found) return undefined;
  const [, year, month, day, hour, minute] = found.map(Number);
  return Date.UTC(year, month - 1, day, hour, minute);
}

export type DayWords = { readonly today: string; readonly tomorrow: string };

/**
 * "Tomorrow, 9:00 AM" · "Today, 5:30 PM" · "Mon, Dec 14, 9:00 AM", in the
 * person's language, counted from today on their own clock.
 */
export function whenWords(
  dueLocal: string,
  zone: string,
  nowMs: number,
  locale: string,
  words: DayWords,
): string {
  const due = plain(dueLocal);
  const today = plain(`${wallClock(zone, nowMs).slice(0, 10)}T00:00`);
  if (due === undefined || today === undefined) return dueLocal;
  const clock = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
  }).format(due);
  const days = Math.floor((due - today) / DAY_MS);
  if (days === 0) return `${words.today}, ${clock}`;
  if (days === 1) return `${words.tomorrow}, ${clock}`;
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(due);
  return `${date}, ${clock}`;
}

/** "4:12 PM": the time in `zone` right now, in the person's language. */
export function clockNow(zone: string, nowMs: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(nowMs));
}

/** "Sao Paulo": the city a zone is named after. */
export function zoneCity(zone: string): string {
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}
