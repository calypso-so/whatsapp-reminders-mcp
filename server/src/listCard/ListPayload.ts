/**
 * What the list card is handed, and how it reads it.
 *
 * `reminders-list` puts a `ListPayload` into its result's `_meta` under
 * `LIST_KEY`. Shared by the server and the page, so it imports nothing but
 * the meter, which is as plain.
 */

import { readUsageMeter, type UsageMeter } from "../planCard/PlanPayload.js";

export const LIST_KEY = "reminder_list";

/** How many reminders a card is handed at most: what the API lists. */
export const LIST_ROWS_MAX = 50;

export type ListShow = "upcoming" | "recent";

export type ListRow = {
  readonly id: string;
  readonly text: string;
  /** The wall-clock time in the person's zone, `YYYY-MM-DDTHH:MM`. */
  readonly dueLocal: string;
  /** The instant it is due, for the ones still to come. */
  readonly dueAtMs?: number;
  /** How it repeats, when it does: `daily`, `weekly`… */
  readonly every?: string;
  /** `scheduled` · `sending` · `sent` · `failed` · `cancelled`. */
  readonly state: string;
  /** The person tapped Done on it. */
  readonly done: boolean;
};

export type ListPayload = {
  readonly v: 1;
  readonly show: ListShow;
  /** The person's zone, when they have confirmed one. */
  readonly zone?: string;
  /** Every reminder still to come, which may be more than the rows. */
  readonly total: number;
  readonly rows: readonly ListRow[];
  /** The month's reminders, where the plan cards are on. */
  readonly meter?: UsageMeter;
};

type Fields = Record<string, unknown>;

const record = (value: unknown): Fields | undefined =>
  value && typeof value === "object" ? (value as Fields) : undefined;

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const DUE_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function rowOf(value: unknown): ListRow | undefined {
  const found = record(value);
  const id = text(found?.id);
  const words = text(found?.text);
  const dueLocal = text(found?.dueLocal);
  const state = text(found?.state);
  if (!id || !dueLocal || !state || !DUE_LOCAL.test(dueLocal)) return undefined;
  const dueAtMs = Number(found?.dueAtMs);
  const every = text(found?.every);
  return {
    id,
    // A reminder that ended a month ago has had its words cleared.
    text: words ?? "",
    dueLocal,
    state,
    done: found?.done === true,
    ...(dueAtMs > 0 ? { dueAtMs } : {}),
    ...(every ? { every } : {}),
  };
}

/**
 * The payload in a tool result, or null when there is none the card can
 * trust: a host that kept `_meta` back, an older server, another shape. The
 * card then shows nothing rather than something wrong.
 */
export function readListPayload(result: unknown): ListPayload | null {
  const found = record(record(record(result)?._meta)?.[LIST_KEY]);
  if (found?.v !== 1 || !Array.isArray(found.rows)) return null;
  if (found.show !== "upcoming" && found.show !== "recent") return null;
  const rows = found.rows
    .slice(0, LIST_ROWS_MAX)
    .map(rowOf)
    .filter((row): row is ListRow => row !== undefined);
  const zone = text(found.zone);
  const total = Number(found.total);
  const meter = readUsageMeter(found.meter);
  return {
    v: 1,
    show: found.show,
    total: total >= rows.length ? Math.floor(total) : rows.length,
    rows,
    ...(zone ? { zone } : {}),
    ...(meter ? { meter } : {}),
  };
}

/** A reminder of the API as the card lists one. */
export function listRow(reminder: unknown): ListRow | undefined {
  const read = record(reminder);
  const id = text(read?.id);
  const dueLocal = text(read?.due_local);
  const state = text(read?.state);
  if (!id || !dueLocal || !state) return undefined;
  const dueUtc = text(read?.due_utc);
  const dueAtMs = dueUtc ? Date.parse(dueUtc) : Number.NaN;
  const every = text(record(read?.repeat)?.every);
  return {
    id,
    text: text(read?.text) ?? "",
    dueLocal,
    state,
    done: read?.acknowledged === true,
    ...(dueAtMs > 0 ? { dueAtMs } : {}),
    ...(every ? { every } : {}),
  };
}
