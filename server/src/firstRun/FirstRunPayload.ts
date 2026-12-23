/**
 * What the first-run card is handed, and how it reads it.
 *
 * A tool that brings the card puts a `FirstRunPayload` into its result's
 * `_meta` under `FIRST_RUN_KEY`; the card's own two tools answer with the
 * same shape. Shared by the server and the page, so it imports nothing.
 */

/** The card's press: confirms the zone it showed and returns the message to send. */
export const START_TOOL = "reminders-first-run-start";
/** The card's look at how far the person has got. Reads only. */
export const WATCH_TOOL = "reminders-first-run-watch";
export const FIRST_RUN_KEY = "first_run";

/**
 * Where a person stands.
 *
 * - `send`: no number yet, and the message is still to send.
 * - `waiting`: the message is written and out; it has not arrived.
 * - `one_tap`: the message arrived; the yes in the reply is left.
 * - `zone`: the number is known; the time zone is still to confirm.
 * - `set`: the reminder is set.
 * - `passed`: the number is known, and the reminder's time went by first.
 * - `ready`: everything is in place and nothing is kept.
 * - `off`: reminders are turned off (STOP, or switched off on our side).
 */
export const FIRST_RUN_STEPS = [
  "send",
  "waiting",
  "one_tap",
  "zone",
  "set",
  "passed",
  "ready",
  "off",
] as const;
export type FirstRunStep = (typeof FIRST_RUN_STEPS)[number];

export const FIRST_RUN_LOCALES = ["en", "es", "pt"] as const;
export type FirstRunLocale = (typeof FIRST_RUN_LOCALES)[number];

export type FirstRunReminder = {
  readonly id: string;
  readonly text: string;
  /** The wall-clock time the person asked for, `YYYY-MM-DDTHH:MM`. */
  readonly dueLocal: string;
  /** How it repeats, when it does: `daily`, `weekly`… */
  readonly every?: string;
};

export type FirstRunLink = {
  /** Seconds the message can still be sent. */
  readonly secondsLeft: number;
  /** Opens WhatsApp with the message written. Only the press returns it. */
  readonly url?: string;
  /** The same link as a code to point a phone's camera at: one `<svg>`. */
  readonly svg?: string;
};

export type FirstRunPayload = {
  readonly v: 1;
  readonly step: FirstRunStep;
  readonly locale: FirstRunLocale;
  readonly reminder?: FirstRunReminder;
  /** The zone the person confirmed, or the one their number's country suggests. */
  readonly zone?: string;
  readonly zoneConfirmed: boolean;
  /** The last digits of the number reminders go to. */
  readonly last4?: string;
  readonly link?: FirstRunLink;
};

type Fields = Record<string, unknown>;

const record = (value: unknown): Fields | undefined =>
  value && typeof value === "object" ? (value as Fields) : undefined;

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

const DUE_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

function reminderOf(value: unknown): FirstRunReminder | undefined {
  const found = record(value);
  const id = text(found?.id);
  const words = text(found?.text);
  const dueLocal = text(found?.dueLocal);
  if (!id || !words || !dueLocal || !DUE_LOCAL.test(dueLocal)) return undefined;
  const every = text(found?.every);
  return { id, text: words, dueLocal, ...(every ? { every } : {}) };
}

function linkOf(value: unknown): FirstRunLink | undefined {
  const found = record(value);
  const seconds = Number(found?.secondsLeft);
  if (!found || !(seconds > 0)) return undefined;
  const url = text(found.url);
  const svg = text(found.svg);
  return {
    secondsLeft: Math.floor(seconds),
    // Only ever WhatsApp's own link, and only ever a drawing.
    ...(url?.startsWith("https://wa.me/") ? { url } : {}),
    ...(svg?.startsWith("<svg") ? { svg } : {}),
  };
}

/**
 * The payload in a tool result, or null when there is none the card can
 * trust: a host that kept `_meta` back, an older server, a shape that is
 * not this one. The card then shows nothing rather than something wrong.
 */
export function readFirstRunPayload(result: unknown): FirstRunPayload | null {
  const found = record(record(record(result)?._meta)?.[FIRST_RUN_KEY]);
  if (found?.v !== 1) return null;
  const step = FIRST_RUN_STEPS.find((known) => known === found.step);
  if (!step) return null;
  const locale =
    FIRST_RUN_LOCALES.find((known) => known === found.locale) ?? "en";
  const reminder = reminderOf(found.reminder);
  const zone = text(found.zone);
  const last4 = text(found.last4);
  const link = linkOf(found.link);
  return {
    v: 1,
    step,
    locale,
    zoneConfirmed: found.zoneConfirmed === true,
    ...(reminder ? { reminder } : {}),
    ...(zone ? { zone } : {}),
    ...(last4 ? { last4 } : {}),
    ...(link ? { link } : {}),
  };
}
