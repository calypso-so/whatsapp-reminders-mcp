import {
  plainClock,
  plainDay,
  plainMoment,
  plainZoneWithOffset,
} from "../plainTime.js";
import { FIRST_RUN_COPY, firstRunLocale } from "./FirstRunCopy.js";
import type { FirstRunReminder } from "./FirstRunPayload.js";

/**
 * What the assistant is given to say during the first run.
 *
 * The same rule as the card: the person sends one message so we know their
 * number. Nothing "connects", and no sentence here says connect, pair or
 * code. Where a card is on screen the words point at it and stop, so the
 * assistant does not repeat in text what the card is already doing.
 */

/** The yes button of the WhatsApp reply, in the language the message was written in. */
export function yesButton(locale: unknown): string {
  return FIRST_RUN_COPY[
    firstRunLocale(typeof locale === "string" ? locale : "")
  ].oneTap.yes;
}

/** `"Call mom", on Monday 7 December at 9:00 AM`. */
function said(reminder: FirstRunReminder): string {
  const when = plainMoment(reminder.dueLocal) ?? reminder.dueLocal;
  return `"${reminder.text}", on ${when}`;
}

const NUMBER_STEP =
  "send one WhatsApp message that is already written, so we know your number";

const NOTHING_READS =
  "It is only so reminders know where to arrive: nothing reads your chats.";

/** Kept, and the card has the button. */
export function keptOnCard(reminder: FirstRunReminder): string {
  return `Your reminder is saved: ${said(reminder)}. One step is left and it is on the card: ${NUMBER_STEP}. It is set the moment that is done.`;
}

/** Kept, the number is known, and the card asks about the time. */
export function keptZoneOnCard(reminder: FirstRunReminder): string {
  return `Your reminder is saved: ${said(reminder)}. One thing is left and it is on the card: confirm the time shown there. It is set the moment you do.`;
}

/** Kept, with the message handed over here because no card is drawn. */
export function keptWithMessage(
  reminder: FirstRunReminder,
  validFor: string,
  locale: unknown,
): string {
  return `Your reminder is saved: ${said(reminder)}. One step is left so it can arrive: ${NUMBER_STEP}. On your phone, open the link; on a computer, point your phone's camera at the picture. Press send, then tap "${yesButton(locale)}" in the reply. ${NOTHING_READS} The link is good for ${validFor}. Tell me when it is done.`;
}

/** Kept, the number is known, and the zone is asked in words. */
export function keptZoneQuestion(
  reminder: FirstRunReminder,
  account: {
    readonly time_zone?: unknown;
    readonly suggested_time_zone?: unknown;
    readonly utc_offset?: unknown;
    readonly local_time_now?: unknown;
  },
): string {
  const zone =
    typeof account.time_zone === "string" && account.time_zone
      ? account.time_zone
      : account.suggested_time_zone;
  const place = plainZoneWithOffset(zone, account.utc_offset);
  const clock = plainClock(account.local_time_now);
  const day = plainDay(account.local_time_now);
  const saved = `Your reminder is saved: ${said(reminder)}. One thing is left: your time zone.`;
  if (place && clock) {
    return `${saved} I have you in ${place}, where it is ${clock} now${day ? `, ${day}` : ""}. Is that right? If it is not, tell me the city you are in.`;
  }
  return `${saved} Which city are you in? I will show you the current time there so you can confirm it.`;
}

/** The status of a person with no number yet. */
export function noNumberYet(
  kept: FirstRunReminder | undefined,
  moment: "issued" | "messaged" | undefined,
  locale: unknown,
  onCard: boolean,
): string {
  const where = onCard ? " The card has the button." : "";
  if (kept && moment === "messaged") {
    return `Your message arrived. One tap is left: in WhatsApp, tap "${yesButton(locale)}" in the reply, and your reminder (${said(kept)}) is set.`;
  }
  if (kept) {
    return `Your reminder is saved and waiting: ${said(kept)}. One step is left: ${NUMBER_STEP}.${where}`;
  }
  if (moment === "messaged") {
    return `Your message arrived. One tap is left: in WhatsApp, tap "${yesButton(locale)}" in the reply.`;
  }
  return `Reminders arrive on your own WhatsApp, and we do not know your number yet. Tell me what to remind you of and when: I will keep it while you ${NUMBER_STEP}. You never type your phone number here.`;
}

/** What to say with the message, asked for by itself. */
export function messageToSend(
  moment: "issued" | "messaged",
  validFor: string,
  locale: unknown,
  onCard: boolean,
): string {
  const button = yesButton(locale);
  if (moment === "messaged") {
    return `Your message arrived. One tap is left: in WhatsApp, tap "${button}" in the reply.`;
  }
  if (onCard) {
    return `The message is on the card: press the button there, send it in WhatsApp, then tap "${button}" in the reply. The card updates by itself. ${NOTHING_READS}`;
  }
  return `To get reminders on your WhatsApp, ${NUMBER_STEP}. On your phone, open the link; on a computer, point your phone's camera at the picture. Press send, then tap "${button}" in the reply. ${NOTHING_READS} The link is good for ${validFor}. Tell me when it is done.`;
}

/**
 * Said to every caller while the first run is on, in place of the usual
 * instructions. It describes the server and how its tools behave, and gives
 * no orders about the assistant's own wording.
 */
export const FIRST_RUN_INSTRUCTIONS = [
  "Remind Me on WhatsApp by Calypso sets reminders that arrive on the user's own WhatsApp at the time they asked for, in their own time zone, with Done and Snooze buttons.",
  "It messages only the user: it cannot message anyone else, it does not read WhatsApp chats, and nothing on WhatsApp answers questions. When the user asks for any of those, do not call a tool; say this connection cannot.",
  "reminders-create takes what to be reminded of and when, and works for a new user too. When the user's WhatsApp number is not known yet it keeps the reminder (`kept: true`) and returns the one step left: the user sends one WhatsApp message that is already written, and taps yes in the reply. That message is how the number is known; nothing connects to their WhatsApp, and a phone number is never typed into the chat. The kept reminder is set the moment that is done.",
  "Where a card is drawn beside the result (`on_card: true`), the card holds that step, the time zone included, and updates by itself.",
  "reminders-status says whether a number is known and the time zone confirmed, what is kept, and its next_step says what is missing. Where no card is drawn, the time zone is confirmed with the user by showing the current time there (local_time_now), then saved with reminders-set-time-zone.",
  "Send reminder times as the user's wall-clock time (due_local, YYYY-MM-DDTHH:MM), worked out from local_time_now or, while no time zone is known, from the user's own current date; never as UTC. After reminders-create, read back when the reminder is due.",
  "Use reminders-list to see what is set, reminders-update to change a reminder and reminders-cancel to cancel one, always by the id the list returned.",
].join(" ");
