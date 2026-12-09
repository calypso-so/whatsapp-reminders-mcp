import type { ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import type { ReminderChanges } from "../api/RemindersApi.js";
import { WRITE } from "../groups.js";
import { reminderOf } from "../reminderView.js";
import { dueLocal, id, repeat, text } from "./inputs.js";
import {
  OVERWRITES_IDEMPOTENT,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";

const inputSchema = {
  id,
  text: text.optional(),
  due_local: dueLocal.optional(),
  repeat,
};

/**
 * `reminders-update`: change a reminder that has not been sent yet.
 *
 * Only what is given changes. `repeat: null` is a change too: it makes a
 * repeating reminder a one-off, so "absent" and "null" are kept apart.
 */
export class UpdateReminderTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-update";
  readonly title = "Change a reminder";
  readonly description =
    "Changes a reminder that has not been sent yet: its `text`, its time (`due_local`, the wall-clock time the user means in their own time zone) or its `repeat` (`repeat: null` makes a repeating reminder a one-off). Give the `id` from reminders-list or reminders-create and only the fields that change; the rest stay as they are. Returns the reminder as it now stands, with `in` saying how long from now it arrives. A reminder that was already sent, failed or cancelled cannot be changed: set a new one instead.";
  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = OVERWRITES_IDEMPOTENT;
  protected readonly failure = "Could not change the reminder.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const changes: ReminderChanges = {
      ...(args.text !== undefined ? { text: args.text } : {}),
      ...(args.due_local !== undefined ? { due_local: args.due_local } : {}),
      ...(args.repeat !== undefined
        ? {
            repeat: args.repeat
              ? { every: args.repeat.every, until: args.repeat.until ?? null }
              : null,
          }
        : {}),
    };
    if (Object.keys(changes).length === 0) {
      throw new Error(
        "Nothing to change: give `text`, `due_local` or `repeat`.",
      );
    }
    return {
      json: {
        updated: true,
        ...reminderOf(await context.api.update(args.id, changes)),
      },
    };
  }
}
