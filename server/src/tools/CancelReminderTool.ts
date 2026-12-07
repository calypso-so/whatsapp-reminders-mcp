import type { ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { WRITE } from "../groups.js";
import { reminderOf } from "../reminderView.js";
import { id } from "./inputs.js";
import { type RemindersContext, RemindersTool } from "./RemindersTool.js";

const inputSchema = { id };

/**
 * `reminders-cancel`: cancel a reminder so it never arrives.
 *
 * The one tool marked destructive: a cancelled reminder does not come back,
 * and for a repeating one every future occurrence goes with it. Cancelling
 * one that is already cancelled answers the same, so it is safe to repeat.
 */
export class CancelReminderTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-cancel";
  readonly title = "Cancel a reminder";
  readonly description =
    "Cancels a reminder so it never arrives. Give the `id` from reminders-list or reminders-create. Returns the reminder that was cancelled, so you can say which one it was. For a repeating reminder this stops every future occurrence. It cannot be undone; the user can set the reminder again. A reminder that was already sent or failed cannot be cancelled.";
  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: false,
  };
  protected readonly failure = "Could not cancel the reminder.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    return {
      json: {
        cancelled: true,
        ...reminderOf(await context.api.cancel(args.id)),
      },
    };
  }
}
