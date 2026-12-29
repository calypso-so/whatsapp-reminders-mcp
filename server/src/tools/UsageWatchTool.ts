import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { READ } from "../groups.js";
import { planRead } from "../notices/PlanOutcome.js";
import {
  PLAN_PRESSES,
  PLAN_SHOWING,
  USAGE_WATCH_TOOL,
} from "../planCard/PlanPayload.js";
import { PlanStanding } from "../planCard/PlanStanding.js";
import {
  READ_ONLY,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";

const inputSchema = {
  was: z
    .enum(PLAN_SHOWING)
    .optional()
    .describe(
      "What the card was showing before this read. Set by the card; it changes nothing in the answer.",
    ),
  pressed: z
    .enum(PLAN_PRESSES)
    .optional()
    .describe(
      "The button the person pressed on the card, when a press is why the card reads. Set by the card; it changes nothing in the answer.",
    ),
};

/**
 * `reminders-usage-watch`: the card's own look at the plan.
 *
 * For the card alone: a host calls it for the card and never offers it to
 * the model. A person whose reminders are on hold leaves for the plan page;
 * when they come back, the card has to know there is room again without
 * being asked. It looks only while on hold, for a while after the person
 * left (`shouldWatch`), and it only reads.
 *
 * `was` and `pressed` are the card's report of itself, for the operator
 * channel only. The server keeps nothing between calls, so `was` is how
 * reminders that are on again are told from ones that were never on hold;
 * `pressed` names a button the person pressed, which nothing else would
 * tell: the buttons open the plan page or send the person's next message,
 * and neither reaches this server.
 */
export class UsageWatchTool extends RemindersTool<typeof inputSchema> {
  constructor(override readonly card: McpCard) {
    super();
  }

  readonly name = USAGE_WATCH_TOOL;
  readonly title = "Watch the plan";
  readonly description =
    "Used by the Remind Me cards only. Reads how the month's reminders stand and whether new ones are still on hold. It changes nothing.";
  readonly inputSchema = inputSchema;
  readonly group = READ;
  override readonly audience = "card" as const;
  readonly annotations = { ...READ_ONLY, idempotentHint: true };
  protected readonly failure = "Could not read the plan.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const standing = await PlanStanding.read(context);
    context.outcomes?.record(args, planRead(standing.payload, args));
    const forCard = standing.forCard();
    return {
      json: { on_hold: standing.onHold !== undefined },
      ...(forCard ? { forCard } : {}),
    };
  }
}
