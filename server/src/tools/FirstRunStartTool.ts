import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import {
  firstRunPayload,
  forCard,
  keptOf,
  reminderForCard,
  stepOf,
} from "../firstRun/FirstRunFacts.js";
import { START_TOOL } from "../firstRun/FirstRunPayload.js";
import { WRITE } from "../groups.js";
import { issueLink } from "./ConnectTool.js";
import {
  CHANGES_IDEMPOTENT,
  fieldsOf,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";

const inputSchema = {
  time_zone: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      "The IANA time zone the card showed when the person pressed its button. Set by the card.",
    ),
  language: z
    .enum(["en", "es", "pt"])
    .optional()
    .describe("The language the card is in. Set by the card."),
};

/**
 * `reminders-first-run-start`: the press on the first-run card.
 *
 * For the card alone: a host calls it for the card and never offers it to
 * the model. The card showed the person a time zone with the time there, and
 * its one button; the press is their yes to that zone, so it is saved here,
 * and nowhere before. Then, for a person with no number yet, the WhatsApp
 * message is written and returned. For a person whose number is known and
 * who only had the zone left, saving it sets the kept reminder.
 *
 * The 15 minutes a message can be sent start at the press, not when the
 * card was drawn.
 */
export class FirstRunStartTool extends RemindersTool<typeof inputSchema> {
  constructor(override readonly card: McpCard) {
    super();
  }

  readonly name = START_TOOL;
  readonly title = "Start the first reminder";
  readonly description =
    "Used by the Remind Me first reminder card only, when the person presses its button. Saves the time zone the card showed and returns the WhatsApp message to send so the number is known.";
  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  override readonly audience = "card" as const;
  readonly annotations = CHANGES_IDEMPOTENT;
  protected readonly failure = "Could not start.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    let account = await context.api.account();
    const before = fieldsOf(account);
    const kept = keptOf(account);
    let set: unknown;
    let dropped: unknown;
    const zone = args.time_zone?.trim();
    if (
      zone &&
      (before.time_zone_confirmed !== true || before.time_zone !== zone)
    ) {
      // The press is the person's yes to the zone the card showed.
      const saved = fieldsOf(await context.api.setTimeZone(zone, true));
      set = saved.held_set;
      dropped = saved.held_passed;
      account = await context.api.account();
    }
    const step = stepOf(account);
    if (step === "send" || step === "waiting" || step === "one_tap") {
      const link = await issueLink(
        context.api,
        args.language,
        fieldsOf(account).locale,
      );
      const payload = await firstRunPayload(account, {
        step: link.moment === "messaged" ? "one_tap" : "waiting",
        url: link.waLink,
        secondsLeft: link.seconds,
      });
      await context.log.event("info", "First run: the message was written.", {
        tool: this.name,
        state: link.moment,
        seconds: link.seconds,
      });
      return { json: { step: payload.step }, forCard: forCard(payload) };
    }
    // The number was known already: the zone was the last thing.
    const reminder = reminderForCard(set);
    const ended =
      step !== "ready" || !kept
        ? {}
        : reminder
          ? { step: "set" as const, reminder }
          : {
              step: "passed" as const,
              reminder: reminderForCard(dropped) ?? kept,
            };
    const payload = await firstRunPayload(account, ended);
    return { json: { step: payload.step }, forCard: forCard(payload) };
  }
}
