import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import { accountGap, accountNextStep } from "../accountStep.js";
import type { FirstRun } from "../firstRun/FirstRun.js";
import {
  firstRunPayload,
  forCard,
  keptOf,
  liveRequest,
} from "../firstRun/FirstRunFacts.js";
import {
  keptZoneOnCard,
  keptZoneQuestion,
  noNumberYet,
} from "../firstRun/FirstRunWords.js";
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

const DESCRIPTION =
  "Whether Remind Me on WhatsApp is ready for this user, and what is missing when it is not. Returns `linked` and the last four digits of the linked WhatsApp number (`phone_last4`); the time zone (`time_zone`), whether the user confirmed it (`time_zone_confirmed`), a suggestion when there is one (`suggested_time_zone`) and the wall-clock time there right now (`local_time_now`, with `utc_offset`); how many reminders were created this month and how many are included (`usage`); whether a reminder can be created now (`can_create`) and, when it cannot, why (`blocked_reason`). `next_step` is what to tell the user, and is absent when everything is ready. Call it first, before any other tool, and again when the user says they finished a step. Use `local_time_now` to work out days like tomorrow or Friday. It changes nothing and takes no input: a phone number or a code is never typed into the chat.";

/** The same tool where the reminder comes first: it also says what is kept. */
const FIRST_RUN_DESCRIPTION =
  "Whether Remind Me on WhatsApp is ready for this user, and what is missing when it is not. Returns `linked` (whether the user's WhatsApp number is known) and its last four digits (`phone_last4`); the time zone (`time_zone`), whether the user confirmed it (`time_zone_confirmed`), a suggestion when there is one (`suggested_time_zone`) and the wall-clock time there right now (`local_time_now`, with `utc_offset`); how many reminders were created this month and how many are included (`usage`); whether a reminder can be created now (`can_create`) and, when it cannot, why (`blocked_reason`). `kept` is a reminder saved for a user whose number or time zone is still missing: it is set the moment that is in place. `next_step` is what to tell the user, and is absent when everything is ready; with `on_card: true` a card beside the result holds that step. Call it when the user asks whether reminders are set up, and again when the user says they finished a step. Use `local_time_now` to work out days like tomorrow or Friday. It changes nothing and takes no input: a phone number is never typed into the chat.";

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
  readonly description: string;
  override readonly card?: McpCard;

  /** `firstRun`: the status also says what is kept, and brings the card. */
  constructor(private readonly firstRun?: FirstRun) {
    super();
    this.description = firstRun ? FIRST_RUN_DESCRIPTION : DESCRIPTION;
    this.card = firstRun?.card;
  }

  readonly inputSchema = {};
  readonly group = READ;
  readonly annotations = READ_ONLY;
  protected readonly failure = "Could not read the reminders status.";

  protected async run(_args: Record<string, never>, context: RemindersContext) {
    const account = await context.api.account();
    const facts = accountView(account);
    const { firstRun } = this;
    if (!firstRun) {
      const nextStep = accountNextStep(facts);
      return {
        json: { ...facts, ...(nextStep ? { next_step: nextStep } : {}) },
      };
    }
    const kept = keptOf(account);
    const onCard = firstRun.drawnBy(context.clientName);
    const nextStep = StatusTool.firstRunStep(account, facts, onCard);
    return {
      json: {
        ...facts,
        ...(kept
          ? { kept: { id: kept.id, text: kept.text, due_local: kept.dueLocal } }
          : {}),
        on_card: onCard,
        ...(nextStep ? { next_step: nextStep } : {}),
      },
      forCard: forCard(await firstRunPayload(account)),
    };
  }

  /** The next step where the reminder comes first: the number and the zone are worded as what they are. */
  private static firstRunStep(
    account: unknown,
    facts: Record<string, unknown>,
    onCard: boolean,
  ): string | undefined {
    const kept = keptOf(account);
    const gap = accountGap(facts);
    if (gap === "not_linked") {
      return noNumberYet(
        kept,
        liveRequest(account)?.state,
        facts.locale,
        onCard,
      );
    }
    if (gap === "time_zone_unconfirmed" && kept) {
      return onCard ? keptZoneOnCard(kept) : keptZoneQuestion(kept, facts);
    }
    return accountNextStep(facts);
  }
}
