import QRCode from "qrcode";
import { firstRunLocale } from "./FirstRunCopy.js";
import {
  FIRST_RUN_KEY,
  type FirstRunPayload,
  type FirstRunReminder,
  type FirstRunStep,
} from "./FirstRunPayload.js";

/**
 * The account as `GET /v1/reminders/account` reports it, read for the first
 * run: where the person stands, the reminder kept for them, and how long the
 * message can still be sent. Facts in, a payload out; no words.
 */

type Fields = Record<string, unknown>;

const fields = (value: unknown): Fields =>
  (value && typeof value === "object" ? value : {}) as Fields;

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value : undefined;

/** A reminder of the API as the card shows one. */
export function reminderForCard(value: unknown): FirstRunReminder | undefined {
  const read = fields(value);
  const id = text(read.id);
  const words = text(read.text);
  const dueLocal = text(read.due_local);
  if (!id || !words || !dueLocal) return undefined;
  const every = text(fields(read.repeat).every);
  return { id, text: words, dueLocal, ...(every ? { every } : {}) };
}

/** The reminder kept for an account with no number or no zone yet. */
export function keptOf(account: unknown): FirstRunReminder | undefined {
  return reminderForCard(fields(account).held);
}

/** The request for the number, while its message can still be sent. */
export function liveRequest(
  account: unknown,
):
  | { readonly state: "issued" | "messaged"; readonly secondsLeft: number }
  | undefined {
  const read = fields(fields(account).link);
  const seconds = Number(read.seconds_left);
  if (!(seconds > 0)) return undefined;
  return {
    state: read.state === "messaged" ? "messaged" : "issued",
    secondsLeft: Math.floor(seconds),
  };
}

/** Whether the API keeps reminders at all: its switch adds `held` to the account. */
export function keepsReminders(account: unknown): boolean {
  return Object.hasOwn(fields(account), "held");
}

/**
 * Where the person stands, from the account alone. `set` and `passed` are
 * about one reminder, so only a caller that knows which one can say them.
 */
export function stepOf(account: unknown): FirstRunStep {
  const read = fields(account);
  const state = text(read.state);
  if (read.blocked_reason === "reminders_disabled" || state === "stopped") {
    return "off";
  }
  const linked = read.linked === true || state === "active";
  if (linked) {
    return keptOf(account) && read.time_zone_confirmed !== true
      ? "zone"
      : "ready";
  }
  const request = liveRequest(account);
  if (!request) return "send";
  return request.state === "messaged" ? "one_tap" : "waiting";
}

/** The link as a drawing a phone's camera reads: one `<svg>` document. */
export function linkDrawing(url: string): Promise<string> {
  return QRCode.toString(url, {
    type: "svg",
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#000000", light: "#ffffff" },
  });
}

export type PayloadExtras = {
  /** Said by a caller that knows what became of one reminder. */
  readonly step?: FirstRunStep;
  readonly reminder?: FirstRunReminder;
  /** The message to send, when this call is the one that wrote it. */
  readonly url?: string;
  readonly secondsLeft?: number;
};

/** What the card is handed for this account. */
export async function firstRunPayload(
  account: unknown,
  extras: PayloadExtras = {},
): Promise<FirstRunPayload> {
  const read = fields(account);
  const step = extras.step ?? stepOf(account);
  const reminder = extras.reminder ?? keptOf(account);
  const confirmed = read.time_zone_confirmed === true;
  const zone = text(read.time_zone) ?? text(read.suggested_time_zone);
  const last4 = text(read.phone_last4);
  const live = step === "waiting" || step === "one_tap";
  const secondsLeft = extras.secondsLeft ?? liveRequest(account)?.secondsLeft;
  return {
    v: 1,
    step,
    locale: firstRunLocale(text(read.locale)),
    zoneConfirmed: confirmed,
    ...(reminder ? { reminder } : {}),
    ...(zone ? { zone } : {}),
    ...(last4 ? { last4 } : {}),
    ...(live && secondsLeft
      ? {
          link: {
            secondsLeft,
            ...(extras.url
              ? { url: extras.url, svg: await linkDrawing(extras.url) }
              : {}),
          },
        }
      : {}),
  };
}

/** The payload where a tool's result carries it for the card. */
export function forCard(payload: FirstRunPayload): Record<string, unknown> {
  return { [FIRST_RUN_KEY]: payload };
}
