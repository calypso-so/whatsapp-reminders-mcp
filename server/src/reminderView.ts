import { plainIn } from "./plainTime.js";

/**
 * One reminder, as the model reads it.
 *
 * The API's fields are named one by one, so a field it adds later is not
 * passed on unread. The seconds until it is due become `in`, the words a
 * person would say; a failed reminder gets a line saying why.
 */

/** Why a reminder did not arrive, by the API's `failure` value. */
export const FAILURE_NOTES: Readonly<Record<string, string>> = {
  missed:
    "It could not be sent within 24 hours of its time, so it was not sent.",
  undeliverable: "WhatsApp could not deliver it to the linked number.",
  stopped: "Reminders were turned off with STOP before it was due.",
  error: "It could not be sent.",
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

function repeatView(
  value: unknown,
): { readonly every: string; readonly until: string | null } | null {
  if (!value || typeof value !== "object") return null;
  const { every, until } = value as Record<string, unknown>;
  return typeof every === "string" ? { every, until: text(until) } : null;
}

export function reminderView(value: unknown): Record<string, unknown> {
  const read = (value && typeof value === "object" ? value : {}) as Record<
    string,
    unknown
  >;
  const failure = text(read.failure);
  const dueIn = plainIn(read.in_seconds);
  const note =
    failure && Object.hasOwn(FAILURE_NOTES, failure)
      ? FAILURE_NOTES[failure]
      : undefined;
  return {
    id: text(read.id),
    text: text(read.text),
    state: text(read.state),
    due_local: text(read.due_local),
    due_utc: text(read.due_utc),
    time_zone: text(read.time_zone),
    repeat: repeatView(read.repeat),
    ...(dueIn ? { in: dueIn } : {}),
    sent_at: text(read.sent_at),
    acknowledged: read.acknowledged === true,
    failure,
    ...(note ? { failure_note: note } : {}),
  };
}

/** The `reminder` of a create, update or cancel answer; an answer without one is not an answer. */
export function reminderOf(answer: unknown): Record<string, unknown> {
  const reminder =
    answer && typeof answer === "object"
      ? (answer as Record<string, unknown>).reminder
      : undefined;
  if (!reminder || typeof reminder !== "object") {
    throw new Error("The answer carried no reminder.");
  }
  const view = reminderView(reminder);
  if (!view.id) throw new Error("The answer carried no reminder.");
  return view;
}
