import {
  plainClock,
  plainDay,
  plainNextMonthStart,
  plainZoneWithOffset,
} from "./plainTime.js";

/**
 * What to tell a person about their reminders set-up, one gap at a time.
 *
 * The API reports facts: is a number linked, is the zone confirmed, was STOP
 * sent, is the month's allowance used. A fact's name tells a person nothing,
 * so each gap gets the one next step instead, in the order a person has to
 * close them. A ready account needs none.
 *
 * The words are the assistant's to say to the user, as written.
 */

/** The account, as `GET /v1/reminders/account` reports it. Read, never trusted blindly. */
export type AccountFacts = {
  readonly state?: unknown;
  readonly linked?: unknown;
  readonly phone_last4?: unknown;
  readonly locale?: unknown;
  readonly time_zone?: unknown;
  readonly time_zone_confirmed?: unknown;
  readonly suggested_time_zone?: unknown;
  readonly local_time_now?: unknown;
  readonly utc_offset?: unknown;
  readonly usage?: unknown;
  readonly can_create?: unknown;
  readonly blocked_reason?: unknown;
};

/** The one thing in the way, or nothing. */
export type AccountGap =
  | "reminders_disabled"
  | "not_linked"
  | "stopped"
  | "time_zone_unconfirmed"
  | "monthly_limit"
  | "service_paused";

/** The button a person taps on WhatsApp to turn reminders on, in the language of their link. */
export const CONFIRM_BUTTON: Readonly<Record<string, string>> = {
  en: "Turn on reminders",
  es: "Activar recordatorios",
  pt: "Ativar lembretes",
};

export function confirmButton(locale: unknown): string {
  return typeof locale === "string" && Object.hasOwn(CONFIRM_BUTTON, locale)
    ? CONFIRM_BUTTON[locale]
    : CONFIRM_BUTTON.en;
}

const text = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

function usageOf(facts: AccountFacts): {
  readonly month: string;
  readonly created?: number;
  readonly included?: number;
} {
  const usage = (
    facts.usage && typeof facts.usage === "object" ? facts.usage : {}
  ) as Record<string, unknown>;
  return {
    month: text(usage.month),
    created: typeof usage.created === "number" ? usage.created : undefined,
    included: typeof usage.included === "number" ? usage.included : undefined,
  };
}

/** "WhatsApp ending in 4756", or "your WhatsApp" when the API gave no digits. */
function numberWords(facts: AccountFacts): string {
  const last4 = text(facts.phone_last4);
  return last4 ? `the WhatsApp number ending in ${last4}` : "your WhatsApp";
}

/**
 * The first thing in the way, in the order a person closes them: the service
 * being off comes before anything they could do; then the number, then
 * STOP, then the zone; the limits come last because they only stop new
 * reminders.
 */
export function accountGap(facts: AccountFacts): AccountGap | undefined {
  const blocked = text(facts.blocked_reason);
  if (blocked === "reminders_disabled") return "reminders_disabled";
  const state = text(facts.state);
  const linked =
    facts.linked === true || state === "active" || state === "stopped";
  if (!linked || blocked === "not_linked") return "not_linked";
  if (state === "stopped" || blocked === "stopped") return "stopped";
  if (
    facts.time_zone_confirmed !== true ||
    blocked === "time_zone_unconfirmed"
  ) {
    return "time_zone_unconfirmed";
  }
  if (blocked === "monthly_limit") return "monthly_limit";
  if (blocked === "service_paused") return "service_paused";
  return undefined;
}

function notLinked(facts: AccountFacts): string {
  const button = confirmButton(facts.locale);
  if (text(facts.state) === "pending") {
    return `Linking your WhatsApp was started and not finished. If you already sent the message, tap "${button}" in the reply on WhatsApp and tell me when it is done. If not, ask me to connect WhatsApp and I will show the link and the QR code again.`;
  }
  return `No WhatsApp number is linked yet, so reminders have nowhere to arrive. Ask me to connect WhatsApp and I will show a link and a QR code: you send one message that is already written, then tap "${button}". You never type a phone number or a code.`;
}

function zoneUnconfirmed(facts: AccountFacts): string {
  const zone = text(facts.time_zone) || text(facts.suggested_time_zone);
  const place = plainZoneWithOffset(zone, facts.utc_offset);
  const clock = plainClock(facts.local_time_now);
  const day = plainDay(facts.local_time_now);
  if (place && clock) {
    const today = day ? `, ${day}` : "";
    return `Before the first reminder I need to confirm your time zone. I have you in ${place}, where it is ${clock} now${today}. Is that right? If it is not, tell me the city you are in.`;
  }
  return "Before the first reminder I need your time zone. Which city are you in? I will show you the current time there so you can confirm it.";
}

function monthlyLimit(facts: AccountFacts): string {
  const { month, created, included } = usageOf(facts);
  const used =
    included !== undefined
      ? `This month's ${included} free reminders are used${created !== undefined ? ` (${created} of ${included})` : ""}.`
      : "This month's free reminders are used.";
  const again = plainNextMonthStart(month);
  const from = again ? `from ${again}` : "next month";
  return `${used} New ones can be set ${from}; the ones already set will still arrive. A larger allowance is coming.`;
}

/** The words for one gap. */
export function gapWords(gap: AccountGap, facts: AccountFacts = {}): string {
  switch (gap) {
    case "reminders_disabled":
      return "Reminders are switched off for now, so none can be set or sent. Nothing is wrong with your account. Try again later.";
    case "not_linked":
      return notLinked(facts);
    case "stopped":
      return `Reminders are turned off for ${numberWords(facts)}, because STOP was sent from it. Reply START in that WhatsApp chat to turn them back on. I cannot turn them on from here.`;
    case "time_zone_unconfirmed":
      return zoneUnconfirmed(facts);
    case "monthly_limit":
      return monthlyLimit(facts);
    case "service_paused":
      return "Reminders are paused on our side for the moment, so new ones cannot be set. The ones you already set are kept. Try again later.";
  }
}

/** What to tell the user next, or nothing when reminders are ready to use. */
export function accountNextStep(facts: AccountFacts): string | undefined {
  const gap = accountGap(facts);
  return gap ? gapWords(gap, facts) : undefined;
}
