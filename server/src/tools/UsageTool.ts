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

const DESCRIPTION =
  "How the user's reminders stand for the current month, in `usage`: how many are used (`created`) of the number their plan includes (`included`), when the count starts again (`resets_at`), how many reminders a month the ones that are set now send (`per_month`, with how many of them repeat in `repeats`; a repeat counts each time it sends), and the plans on offer (`plans`) with the one that covers that number (`fits`). `on_hold` is true when the month's reminders are all used, so new ones wait; `change_plan_at` is the page where the plan is changed; `summary` says how it stands in one sentence. With `on_card: true` a card beside the result shows the numbers and the plans, so `summary` is all that needs saying and no table or list of plans is added. It changes nothing. Use it when the user asks how many reminders they have left, about their plan or limit, why a reminder was not set, or which plan fits them.";

/**
 * `reminders-usage`: the month's reminders and the plan.
 *
 * It only reads, and it answers at the limit too: that is the moment a
 * person most needs to know where they stand. Its answer also carries the
 * card's part, drawn on the list card's page.
 */
export class UsageTool extends RemindersTool {
  readonly name = USAGE_TOOL;
  readonly title = "Reminders and plan";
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
