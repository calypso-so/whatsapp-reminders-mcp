import type { ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { READ } from "../groups.js";
import { reminderView } from "../reminderView.js";
import {
  fieldsOf,
  READ_ONLY,
  type RemindersContext,
  RemindersTool,
  textOrNull,
} from "./RemindersTool.js";

const inputSchema = {
  show: z
    .enum(["upcoming", "recent"])
    .optional()
    .describe(
      "`upcoming` (the default): the reminders still to arrive, soonest first. `recent`: the ones sent, failed or cancelled in the last 30 days, newest first.",
    ),
};

/**
 * `reminders-list`: the person's reminders, with their local times.
 *
 * It is also where the ids come from: changing or cancelling a reminder
 * starts with finding it here.
 */
export class ListRemindersTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-list";
  readonly title = "List reminders";
  readonly description =
    "The user's reminders with their local times and states. `show: upcoming` (the default) lists the ones still to arrive, soonest first; `show: recent` lists the ones sent, failed or cancelled in the last 30 days, newest first. Each reminder has its `id`, `text`, `state`, `due_local` in `time_zone`, `repeat`, `in` (how long from now, for the ones still to come), whether the user tapped Done on it (`acknowledged`) and, for one that failed, why (`failure_note`). `pending_count` counts every reminder still to arrive, and `local_time_now` is the wall-clock time in the user's zone. 50 at most. It changes nothing. Use it before reminders-update or reminders-cancel to get the id.";
  readonly inputSchema = inputSchema;
  readonly group = READ;
  readonly annotations = READ_ONLY;
  protected readonly failure = "Could not list the reminders.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const read = fieldsOf(await context.api.list(args.show));
    if (!Array.isArray(read.reminders)) {
      throw new Error("The answer carried no reminders.");
    }
    return {
      json: {
        show: textOrNull(read.show) ?? args.show ?? "upcoming",
        time_zone: textOrNull(read.time_zone),
        local_time_now: textOrNull(read.local_time_now),
        pending_count:
          typeof read.pending_count === "number" ? read.pending_count : null,
        reminders: read.reminders.map(reminderView),
      },
    };
  }
}
