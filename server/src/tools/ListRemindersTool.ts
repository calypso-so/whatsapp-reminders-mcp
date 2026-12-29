import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { READ } from "../groups.js";
import type { ListCardOffer } from "../listCard/ListCardRollout.js";
import {
  LIST_KEY,
  type ListPayload,
  type ListRow,
  listRow,
} from "../listCard/ListPayload.js";
import { meterShown } from "../notices/PlanOutcome.js";
import { plainMoment } from "../plainTime.js";
import { PlanStanding } from "../planCard/PlanStanding.js";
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

const DESCRIPTION =
  "The user's reminders with their local times and states. `show: upcoming` (the default) lists the ones still to arrive, soonest first; `show: recent` lists the ones sent, failed or cancelled in the last 30 days, newest first. Each reminder has its `id`, `text`, `state`, `due_local` in `time_zone`, `repeat`, `in` (how long from now, for the ones still to come), whether the user tapped Done on it (`acknowledged`) and, for one that failed, why (`failure_note`). `pending_count` counts every reminder still to arrive, and `local_time_now` is the wall-clock time in the user's zone. 50 at most. It changes nothing. Use it before reminders-update or reminders-cancel to get the id.";

/** The same tool with its card: the answer also says what the card shows. */
const CARD_DESCRIPTION = `${DESCRIPTION} \`summary\` says in one sentence how many there are and which is next. With \`on_card: true\` a card beside the result lists them by day, so \`summary\` is all that needs saying and the list is not repeated in text.`;

/** One sentence for the whole list: how many, and which is next. */
export function listSummary(
  show: "upcoming" | "recent",
  rows: readonly ListRow[],
  total: number,
  nextIn: unknown,
): string {
  if (show === "recent") {
    return rows.length === 0
      ? "Nothing was sent or cancelled in the last 30 days."
      : `${rows.length} reminder${rows.length === 1 ? "" : "s"} from the last 30 days.`;
  }
  const [next] = rows;
  if (!next) return "Nothing is coming up.";
  const when = plainMoment(next.dueLocal) ?? next.dueLocal;
  const dueIn = typeof nextIn === "string" ? `, ${nextIn}` : "";
  const count = `${total} upcoming reminder${total === 1 ? "" : "s"}`;
  return `${count}. Next: "${next.text}", on ${when}${dueIn}.`;
}

/**
 * `reminders-list`: the person's reminders, with their local times.
 *
 * It is also where the ids come from: changing or cancelling a reminder
 * starts with finding it here.
 */
export class ListRemindersTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-list";
  readonly title = "List reminders";
  readonly description: string;
  override readonly card?: McpCard;

  /** `offer`: the list comes with a card that lays it out by day. */
  constructor(private readonly offer?: ListCardOffer) {
    super();
    this.description = offer ? CARD_DESCRIPTION : DESCRIPTION;
    this.card = offer?.card;
  }

  readonly inputSchema = inputSchema;
  readonly group = READ;
  readonly annotations = READ_ONLY;
  protected readonly failure = "Could not list the reminders.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const { offer } = this;
    const [listed, standing] = await Promise.all([
      context.api.list(args.show),
      offer ? this.standing(context) : undefined,
    ]);
    const read = fieldsOf(listed);
    if (!Array.isArray(read.reminders)) {
      throw new Error("The answer carried no reminders.");
    }
    const show = read.show === "recent" || args.show === "recent";
    const reminders = read.reminders.map(reminderView);
    const answer = {
      show: textOrNull(read.show) ?? args.show ?? "upcoming",
      time_zone: textOrNull(read.time_zone),
      local_time_now: textOrNull(read.local_time_now),
      pending_count:
        typeof read.pending_count === "number" ? read.pending_count : null,
      reminders,
    };
    if (!offer) return { json: answer };

    const rows = read.reminders
      .map(listRow)
      .filter((row): row is ListRow => row !== undefined);
    const zone = textOrNull(read.time_zone);
    const total = show ? rows.length : (answer.pending_count ?? rows.length);
    const onCard = offer.drawnBy(context.clientName);
    const summary = listSummary(
      show ? "recent" : "upcoming",
      rows,
      total,
      reminders[0]?.in,
    );
    if (standing?.onHold) {
      // Nothing more can be set this month: the card says so, and how the
      // plan stands, where it would have listed. The words still say both.
      const plan = standing.noted(context, args).fields(onCard);
      return {
        json: { ...answer, ...plan, summary: `${summary} ${plan.summary}` },
        forCard: standing.forCard(),
      };
    }
    const meter = standing?.meter;
    if (meter) context.outcomes?.record(args, meterShown(meter));
    const payload: ListPayload = {
      v: 1,
      show: show ? "recent" : "upcoming",
      total,
      rows,
      ...(zone ? { zone } : {}),
      ...(meter ? { meter } : {}),
    };
    return {
      json: { ...answer, on_card: onCard, summary },
      forCard: { [LIST_KEY]: payload },
    };
  }

  /**
   * How the month and the plan stand, where the plan cards are on. Asked
   * beside the list, and a failure costs the card its line, never the list.
   * It is the one read of the account this tool makes, so it is the plan's
   * own: the same answer serves the line and, at the limit, the plan faces.
   */
  private async standing(
    context: RemindersContext,
  ): Promise<PlanStanding | undefined> {
    if (!context.planCards) return undefined;
    try {
      return await PlanStanding.read(context);
    } catch {
      return undefined;
    }
  }
}
