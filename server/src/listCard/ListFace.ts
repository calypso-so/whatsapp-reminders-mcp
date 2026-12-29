import { fill } from "../firstRun/FirstRunCopy.js";
import type { FirstRunLocale } from "../firstRun/FirstRunPayload.js";
import { zoneCity } from "../firstRun/FirstRunTimes.js";
import { type FaceMeter, meterFace } from "../planCard/PlanFace.js";
import { LIST_COPY, type ListCopy } from "./ListCopy.js";
import {
  byDay,
  type Countdown,
  clockOf,
  countdown,
  dateOf,
  ROW_COUNTDOWN_WITHIN_MS,
} from "./ListDays.js";
import type { ListPayload, ListRow, ListShow } from "./ListPayload.js";

/** How many rows show under the next one before "Show more". */
export const ROWS_SHOWN = 6;

export type FaceRow = {
  readonly id: string;
  readonly text: string;
  /** "3:16 PM" */
  readonly time: string;
  /** "Every week", for one that repeats. */
  readonly repeat?: string;
  /** "in 8 min", for one due within a day. */
  readonly soon?: string;
  /** "Done" · "Sent" · "Not sent" · "Cancelled" · "Sending". */
  readonly status?: string;
  readonly look?: "ok" | "bad" | "off";
  /** "Today, 3:16 PM": how the reminder is named when the person asks about it. */
  readonly when: string;
  /** Whether Change and Cancel are offered: only for one still to come. */
  readonly open: boolean;
};

export type FaceSection = {
  readonly label: string;
  readonly rows: readonly FaceRow[];
};

/** Everything the page draws. The page decides nothing. */
export type ListFace = {
  readonly locale: FirstRunLocale;
  readonly show: ListShow;
  readonly chip: string;
  /** The month's reminders, under the top line. */
  readonly meter?: FaceMeter;
  /** The next reminder to arrive, on top. */
  readonly next?: FaceRow;
  readonly sections: readonly FaceSection[];
  /** Rows behind "Show more". */
  readonly more: number;
  /** Reminders that are set and were not handed to the card. */
  readonly notListed: number;
  /** "Santiago time" */
  readonly zone?: string;
  readonly empty?: { readonly title: string; readonly body: string };
};

function soon(
  found: Countdown | undefined,
  copy: ListCopy,
): string | undefined {
  if (!found) return undefined;
  if (found.unit === "now") return copy.inTime.now;
  if (found.unit === "hours_minutes") {
    return fill(copy.inTime.hoursMinutes, {
      h: String(found.hours),
      m: String(found.minutes),
    });
  }
  return fill(
    found.unit === "minutes" ? copy.inTime.minutes : copy.inTime.hours,
    { n: String(found.count) },
  );
}

function dayLabel(
  day: string,
  daysAway: number,
  locale: string,
  copy: ListCopy,
): string {
  if (daysAway === 0) return copy.today;
  if (daysAway === 1) return copy.tomorrow;
  if (daysAway === -1) return copy.yesterday;
  return dateOf(day, locale);
}

function status(
  row: ListRow,
  copy: ListCopy,
): Pick<FaceRow, "status" | "look"> {
  switch (row.state) {
    case "sent":
      return row.done
        ? { status: copy.status.done, look: "ok" }
        : { status: copy.status.sent, look: "ok" };
    case "failed":
      return { status: copy.status.failed, look: "bad" };
    case "cancelled":
      return { status: copy.status.cancelled, look: "off" };
    case "sending":
      return { status: copy.status.sending };
    default:
      return {};
  }
}

/**
 * The list as the card draws it: the next reminder on top, the rest under
 * their days, in the person's language and on their own clock.
 *
 * `deviceZone` stands in for an account that has confirmed no zone, which
 * only happens for a person with nothing set.
 */
export function listFace(
  payload: ListPayload,
  nowMs: number,
  locale: FirstRunLocale,
  deviceZone: string | undefined,
  showAll: boolean,
): ListFace {
  const copy = LIST_COPY[locale];
  const zone = payload.zone ?? deviceZone ?? "UTC";
  const upcoming = payload.show === "upcoming";
  const face = (row: ListRow, label: string, first: boolean): FaceRow => {
    const time = clockOf(row.dueLocal, locale);
    const repeat = row.every ? copy.every[row.every] : undefined;
    // The next one counts down through its whole last day; a row only when
    // it is hours away.
    const within = first ? undefined : ROW_COUNTDOWN_WITHIN_MS;
    const left = upcoming
      ? soon(countdown(row.dueAtMs, nowMs, within), copy)
      : undefined;
    return {
      id: row.id,
      text: row.text || copy.noWords,
      time,
      when: `${label}, ${time}`,
      open: row.state === "scheduled",
      ...status(row, copy),
      ...(repeat ? { repeat } : {}),
      ...(left ? { soon: left } : {}),
    };
  };
  const days = byDay(payload.rows, zone, nowMs).map((section, at) => {
    const label = dayLabel(section.day, section.daysAway, locale, copy);
    return {
      label,
      rows: section.rows.map((row, index) =>
        face(row, label, upcoming && at === 0 && index === 0),
      ),
    };
  });
  // The first reminder to come stands on top, out of its day.
  const next = upcoming ? days[0]?.rows[0] : undefined;
  const rest = next
    ? days
        .map((section, index) =>
          index === 0 ? { ...section, rows: section.rows.slice(1) } : section,
        )
        .filter((section) => section.rows.length > 0)
    : days;
  const listed = rest.reduce((sum, section) => sum + section.rows.length, 0);
  let room = showAll ? listed : ROWS_SHOWN;
  const sections: FaceSection[] = [];
  for (const section of rest) {
    if (room <= 0) break;
    sections.push({ ...section, rows: section.rows.slice(0, room) });
    room -= section.rows.length;
  }
  const nothing = payload.rows.length === 0;
  return {
    locale,
    show: payload.show,
    // With nothing to count, the empty words say it all.
    chip: nothing
      ? ""
      : !upcoming
        ? copy.recent
        : payload.total === 1
          ? copy.upcomingOne
          : fill(copy.upcoming, { n: String(payload.total) }),
    sections,
    more: showAll ? 0 : Math.max(0, listed - ROWS_SHOWN),
    notListed: upcoming ? Math.max(0, payload.total - payload.rows.length) : 0,
    ...(next ? { next } : {}),
    ...(payload.meter ? { meter: meterFace(payload.meter, locale) } : {}),
    ...(payload.zone
      ? { zone: fill(copy.zone, { city: zoneCity(zone) }) }
      : {}),
    ...(nothing ? { empty: upcoming ? copy.empty : copy.emptyRecent } : {}),
  };
}
