import type { ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { reminderForCard } from "../firstRun/FirstRunFacts.js";
import { WRITE } from "../groups.js";
import { plainClock, plainDay, plainZoneWithOffset } from "../plainTime.js";
import { REFUSALS } from "../refusals.js";
import { reminderView } from "../reminderView.js";
import { zonePreview } from "../zonePreview.js";
import { reminderSetWords } from "./CreateReminderTool.js";
import {
  fieldsOf,
  OVERWRITES_IDEMPOTENT,
  type RemindersContext,
  RemindersTool,
  textOrNull,
} from "./RemindersTool.js";

const inputSchema = {
  time_zone: z
    .string()
    .min(1)
    .max(64)
    .describe(
      "The user's time zone as an IANA name, for example America/Bogota, Europe/Madrid or America/Mexico_City. Work it out from the city the user names; never an abbreviation like EST and never an offset.",
    ),
  confirmed_by_user: z
    .boolean()
    .describe(
      "False to only look: it returns the current time in that zone and saves nothing, so you can ask the user whether it is right. True to save the zone, and only after the user said yes to it shown with its current time.",
    ),
};

/** "Bogota (UTC−5), where it is 3:42 pm now, Sunday 6 December". */
function zoneNow(zone: unknown, offset: unknown, local: unknown): string {
  const place = plainZoneWithOffset(zone, offset) ?? "that zone";
  const clock = plainClock(local);
  const day = plainDay(local);
  return clock
    ? `${place}, where it is ${clock} now${day ? `, ${day}` : ""}`
    : place;
}

/** What to say once the zone is saved, with how many reminders moved to keep their clock time. */
export function zoneSavedWords(
  zone: unknown,
  offset: unknown,
  local: unknown,
  moved: number,
): string {
  const kept =
    moved > 0
      ? ` ${moved} pending reminder${moved === 1 ? "" : "s"} moved so ${moved === 1 ? "it keeps its" : "they keep their"} clock time there.`
      : "";
  return `Your time zone is set to ${zoneNow(zone, offset, local)}.${kept} Reminder times are read in that zone from now on.`;
}

/**
 * `reminders-set-time-zone`: confirm the person's time zone.
 *
 * A zone's name is not something a person can check; the time there is. So
 * the tool has two moves. Asked without the person's yes, it only reads the
 * clock in that zone and hands back the question to put to them. Asked with
 * it, it saves the zone, and the API moves every pending reminder so 9:00
 * stays 9:00 where the person is now.
 */
export class SetTimeZoneTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-set-time-zone";
  readonly title = "Confirm the time zone";
  readonly description = [
    "Confirms the user's time zone, which is required before the first reminder and decides when every reminder arrives.",
    "",
    "With `confirmed_by_user: false` it saves nothing and returns the wall-clock time in that zone right now (`local_time_now`, `utc_offset`) and `next_step`, the question to ask. Use it when the user names a city, or says the zone shown by reminders-status is wrong.",
    "With `confirmed_by_user: true` it saves the zone. Send true only after the user said yes to the zone shown with its current time. It returns the zone, the time there, how many pending reminders moved to keep their clock time (`reminders_moved`), and `next_step`.",
    "`time_zone` is an IANA name such as America/Bogota.",
  ].join("\n");
  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = OVERWRITES_IDEMPOTENT;
  protected readonly failure = "Could not set the time zone.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    if (!args.confirmed_by_user) return SetTimeZoneTool.preview(args.time_zone);

    const saved = fieldsOf(
      await context.api.setTimeZone(args.time_zone.trim(), true),
    );
    const zone = textOrNull(saved.time_zone);
    if (!zone) throw new Error("The answer carried no time zone.");
    const local = textOrNull(saved.local_time_now);
    const offset = textOrNull(saved.utc_offset);
    const moved =
      typeof saved.reminders_moved === "number" ? saved.reminders_moved : 0;
    // A reminder kept for a person who only had the zone left is set by
    // this very save, where the API keeps reminders.
    const set = saved.held_set ? reminderView(saved.held_set) : undefined;
    // One whose time had gone by was dropped by this save instead: nobody
    // else tells the person, so the answer does.
    const dropped = set ? undefined : reminderForCard(saved.held_passed);
    const savedWords = zoneSavedWords(zone, offset, local, moved);
    return {
      json: {
        time_zone: zone,
        time_zone_confirmed: saved.time_zone_confirmed === true,
        local_time_now: local,
        utc_offset: offset,
        reminders_moved: moved,
        ...(set ? { reminder: set } : {}),
        ...(dropped
          ? {
              not_set: {
                id: dropped.id,
                text: dropped.text,
                due_local: dropped.dueLocal,
              },
            }
          : {}),
        next_step: set
          ? reminderSetWords(set)
          : dropped
            ? `${savedWords} Your reminder "${dropped.text}" was for a time that has gone by, so it was not set. Tell me a new time for it.`
            : savedWords,
      },
    };
  }

  /** The clock in the zone, and the question to ask. Nothing is saved. */
  private static preview(timeZone: string) {
    const now = zonePreview(timeZone);
    if (!now) throw new Error(REFUSALS.invalid_time_zone);
    return {
      json: {
        ...now,
        time_zone_confirmed: false,
        next_step: `I have you in ${zoneNow(now.time_zone, now.utc_offset, now.local_time_now)}. Is that right?`,
      },
    };
  }
}
