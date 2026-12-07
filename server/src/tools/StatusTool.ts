import { accountNextStep } from "../accountStep.js";
import { READ } from "../groups.js";
import {
  fieldsOf,
  READ_ONLY,
  type RemindersContext,
  RemindersTool,
  textOrNull,
} from "./RemindersTool.js";

/** The account's facts, named one by one: a field the API adds later is not passed on unread. */
export function accountView(answer: unknown): Record<string, unknown> {
  const read = fieldsOf(answer);
  const state = textOrNull(read.state);
  if (!state) throw new Error("The answer carried no state.");
  const usage = fieldsOf(read.usage);
  return {
    state,
    linked: read.linked === true,
    phone_last4: textOrNull(read.phone_last4),
    locale: textOrNull(read.locale),
    time_zone: textOrNull(read.time_zone),
    time_zone_confirmed: read.time_zone_confirmed === true,
    suggested_time_zone: textOrNull(read.suggested_time_zone),
    suggestion_source: textOrNull(read.suggestion_source),
    local_time_now: textOrNull(read.local_time_now),
    utc_offset: textOrNull(read.utc_offset),
    usage: {
      month: textOrNull(usage.month),
      created: typeof usage.created === "number" ? usage.created : null,
      included: typeof usage.included === "number" ? usage.included : null,
    },
    can_create: read.can_create === true,
    blocked_reason: textOrNull(read.blocked_reason),
  };
}

/**
 * `reminders-status`: whether reminders are ready for this person, and the
 * one next step when they are not.
 *
 * Every conversation starts here. It takes no input, so there is nothing a
 * person could be asked to type into it: no phone number, no code.
 */
export class StatusTool extends RemindersTool {
  readonly name = "reminders-status";
  readonly title = "Reminders status";
  readonly description =
    "Whether Remind Me on WhatsApp is ready for this user, and what is missing when it is not. Returns `linked` and the last four digits of the linked WhatsApp number (`phone_last4`); the time zone (`time_zone`), whether the user confirmed it (`time_zone_confirmed`), a suggestion when there is one (`suggested_time_zone`) and the wall-clock time there right now (`local_time_now`, with `utc_offset`); how many reminders were created this month and how many are included (`usage`); whether a reminder can be created now (`can_create`) and, when it cannot, why (`blocked_reason`). `next_step` is what to tell the user, and is absent when everything is ready. Call it first, before any other tool, and again when the user says they finished a step. Use `local_time_now` to work out days like tomorrow or Friday. It changes nothing and takes no input: a phone number or a code is never typed into the chat.";
  readonly inputSchema = {};
  readonly group = READ;
  readonly annotations = READ_ONLY;
  protected readonly failure = "Could not read the reminders status.";

  protected async run(_args: Record<string, never>, context: RemindersContext) {
    const facts = accountView(await context.api.account());
    const nextStep = accountNextStep(facts);
    return { json: { ...facts, ...(nextStep ? { next_step: nextStep } : {}) } };
  }
}
