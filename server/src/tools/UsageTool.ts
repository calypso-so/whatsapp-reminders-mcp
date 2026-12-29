import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import { READ } from "../groups.js";
import type { ListCardOffer } from "../listCard/ListCardRollout.js";
import { USAGE_TOOL } from "../planCard/PlanPayload.js";
import { PlanStanding } from "../planCard/PlanStanding.js";
import {
  READ_ONLY,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";

/**
 * What the tool reads, and nothing about what is sold: a directory's scan
 * holds a new tool back when its listing speaks of plans on offer or of
 * where a plan is changed. The answer still carries those (`plans`, `fits`,
 * `change_plan_at`); they are for the card and for the questions that
 * follow, and need no listing.
 */
const DESCRIPTION =
  "How the user's reminders stand for the current month, in `usage`: how many are used (`created`) of the number included (`included`), when the count starts again (`resets_at`), and how many reminders a month the ones that are set now send (`per_month`, with how many of them repeat in `repeats`; a repeat counts each time it sends). `on_hold` is true when the month's reminders are all used, so new ones wait; `summary` says how it stands in one sentence. With `on_card: true` a card beside the result shows the numbers, so `summary` is all that needs saying and they are not repeated in text. It changes nothing. Use it when the user asks how many reminders they have left, about their monthly limit, when the count starts again, how many reminders a month they need, or why a reminder was not set.";

/**
 * `reminders-usage`: how the month's reminders stand, and the plan with them.
 *
 * It only reads, and it answers at the limit too: that is the moment a
 * person most needs to know where they stand. Its answer also carries the
 * card's part, drawn on the list card's page.
 */
export class UsageTool extends RemindersTool {
  readonly name = USAGE_TOOL;
  readonly title = "Reminders this month";
  readonly description = DESCRIPTION;
  readonly inputSchema = {};
  readonly group = READ;
  readonly annotations = { ...READ_ONLY, idempotentHint: true };
  override readonly card: McpCard;
  protected readonly failure = "Could not read the plan.";

  /** `offer`: the page the plan faces are drawn on, and who draws it. */
  constructor(private readonly offer: ListCardOffer) {
    super();
    this.card = offer.card;
  }

  protected async run(args: Record<string, never>, context: RemindersContext) {
    return (await PlanStanding.read(context))
      .noted(context, args)
      .output(this.offer.drawnBy(context.clientName));
  }
}
