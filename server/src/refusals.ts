import { CalypsoApiError } from "@calypsohq/elephant-mcp-server/kit";

/**
 * A refusal from the reminders API, in a sentence.
 *
 * The API refuses with a code (`due_too_far`, `not_pending`) and leaves the
 * words to this server. Each code gets one plain sentence: what is wrong and
 * what to do about it. A code this server does not know gets none, and the
 * tool falls back to the API's own message.
 */
export const REFUSALS: Readonly<Record<string, string>> = {
  not_linked:
    "No WhatsApp number is linked yet, so there is nowhere to send a reminder. Link one first with reminders-connect.",
  time_zone_unconfirmed:
    "The time zone is not confirmed yet. Confirm it first: reminders-status shows the zone and the current time there.",
  stopped:
    "Reminders are turned off because STOP was sent from the linked WhatsApp. Replying START in that WhatsApp chat turns them back on; it cannot be done from here.",
  too_many_pending:
    "There are already 50 reminders waiting, which is the most allowed. Cancel one that is no longer needed, then set this one.",
  not_pending:
    "That reminder can no longer be changed or cancelled: it was already sent, is being sent right now, or failed.",
  reminder_not_found:
    "There is no reminder with that id. List the reminders with reminders-list and use an id from the list.",
  invalid_time_zone:
    "That is not a time zone name this service knows. Use the IANA name for the user's city, for example America/Bogota or Europe/Madrid.",
  confirmation_required:
    "The time zone is saved only after the user says yes to it. Show the zone with the current time there, and send confirmed_by_user: true once they agree.",
  invalid_due_local:
    "The time must be the user's wall-clock time written as YYYY-MM-DDTHH:MM, for example 2026-12-11T09:00, with no seconds and no offset.",
  due_too_soon:
    "That time is less than a minute away or already past. Pick a time at least one minute from now.",
  due_too_far:
    "That time is more than a year away. A reminder can be set up to one year ahead.",
  invalid_text:
    "The reminder needs a text of 1 to 300 characters, saying what to be reminded of.",
  invalid_repeat:
    "The repeat is not valid. `every` is daily, weekdays, weekly, monthly or yearly, and `until`, when given, is a date on or after the first reminder.",
  monthly_limit:
    "This month's free reminders are all used. New ones can be set from the 1st of next month; the ones already set will still arrive.",
  service_paused:
    "Reminders are paused on our side for the moment, so new ones cannot be set. The ones already set are kept. Try again later.",
  reminders_disabled:
    "Reminders are switched off for now, so none can be set or sent. Try again later.",
};

/** The codes that say the account is not ready, not that the input was wrong. */
export const ACCOUNT_REFUSALS: ReadonlySet<string> = new Set([
  "not_linked",
  "time_zone_unconfirmed",
  "stopped",
  "monthly_limit",
  "service_paused",
  "reminders_disabled",
]);

/** The API's code on a failed call, when it gave one. */
export function refusalCode(error: unknown): string | undefined {
  return error instanceof CalypsoApiError ? error.code : undefined;
}

/** The sentence for a code, or nothing for a code this server does not know. */
export function refusalSentence(code: string | undefined): string | undefined {
  return code && Object.hasOwn(REFUSALS, code) ? REFUSALS[code] : undefined;
}

/** The sentence for a failed call, or nothing when the API gave no code this server knows. */
export function refusalFor(error: unknown): string | undefined {
  return refusalSentence(refusalCode(error));
}
