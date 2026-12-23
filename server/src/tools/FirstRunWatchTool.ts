import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import {
  firstRunPayload,
  forCard,
  keptOf,
  reminderForCard,
  stepOf,
} from "../firstRun/FirstRunFacts.js";
import { WATCH_TOOL } from "../firstRun/FirstRunPayload.js";
import { READ } from "../groups.js";
import { id } from "./inputs.js";
import {
  fieldsOf,
  READ_ONLY,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";

const inputSchema = {
  reminder_id: id
    .optional()
    .describe("The reminder the card is showing. Set by the card."),
};

/**
 * `reminders-first-run-watch`: the first-run card's own look.
 *
 * For the card alone: a host calls it for the card and never offers it to
 * the model. It only reads. While the message can still arrive the card
 * looks every few seconds, and a card opened again a day later looks once
 * and shows where the person stands now.
 *
 * One read of the account per call. When the number has just become known
 * and nothing is kept any more, the reminders are read to say what became of
 * the card's own: it is among those that are set, or its time went by first
 * and it was dropped.
 */
export class FirstRunWatchTool extends RemindersTool<typeof inputSchema> {
  constructor(override readonly card: McpCard) {
    super();
  }

  readonly name = WATCH_TOOL;
  readonly title = "Watch the first reminder";
  readonly description =
    "Used by the Remind Me first reminder card only. Reads whether the person's WhatsApp message has arrived and whether their reminder is set. It changes nothing.";
  readonly inputSchema = inputSchema;
  readonly group = READ;
  override readonly audience = "card" as const;
  readonly annotations = { ...READ_ONLY, idempotentHint: true };
  protected readonly failure = "Could not read the first reminder.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const account = await context.api.account();
    const step = stepOf(account);
    if (step !== "ready" || !args.reminder_id || keptOf(account)) {
      const payload = await firstRunPayload(account);
      return { json: { step: payload.step }, forCard: forCard(payload) };
    }
    const set = await this.find(context, "upcoming", args.reminder_id);
    if (set) {
      const payload = await firstRunPayload(account, {
        step: "set",
        reminder: reminderForCard(set),
      });
      return { json: { step: payload.step }, forCard: forCard(payload) };
    }
    // Not waiting to be sent. Dropped because its time went by, or long done.
    const ended = await this.find(context, "recent", args.reminder_id);
    const payload = await firstRunPayload(account, {
      step: ended?.state === "cancelled" ? "passed" : "ready",
    });
    return { json: { step: payload.step }, forCard: forCard(payload) };
  }

  private async find(
    context: RemindersContext,
    show: "upcoming" | "recent",
    reminderId: string,
  ): Promise<Record<string, unknown> | undefined> {
    const { reminders } = fieldsOf(await context.api.list(show));
    return (Array.isArray(reminders) ? reminders : [])
      .map(fieldsOf)
      .find((reminder) => reminder.id === reminderId);
  }
}
