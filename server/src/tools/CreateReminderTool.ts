import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { accountGap, gapWords } from "../accountStep.js";
import type { NewReminder } from "../api/RemindersApi.js";
import type { FirstRun } from "../firstRun/FirstRun.js";
import {
  firstRunPayload,
  forCard,
  reminderForCard,
  stepOf,
} from "../firstRun/FirstRunFacts.js";
import {
  keptOnCard,
  keptWithMessage,
  keptZoneOnCard,
  keptZoneQuestion,
} from "../firstRun/FirstRunWords.js";
import { WRITE } from "../groups.js";
import { linkQr } from "../link/LinkQr.js";
import { plainDate, plainMoment, plainZone } from "../plainTime.js";
import { MONTHLY_LIMIT } from "../planCard/PlanAnswer.js";
import { PlanStanding } from "../planCard/PlanStanding.js";
import { ACCOUNT_REFUSALS, refusalCode, refusalSentence } from "../refusals.js";
import { reminderOf } from "../reminderView.js";
import { issueLink, validFor } from "./ConnectTool.js";
import { dueLocal, repeat, text } from "./inputs.js";
import {
  fieldsOf,
  type RemindersContext,
  RemindersTool,
} from "./RemindersTool.js";
import { accountView } from "./StatusTool.js";

const inputSchema = { text, due_local: dueLocal, repeat };

/** A reminder that is still to arrive. */
const PENDING: ReadonlySet<unknown> = new Set(["scheduled", "sending"]);
/** Kept for a person whose number or time zone is still missing. */
const KEPT = "held";

const DESCRIPTION = [
  "Sets a reminder that arrives on the user's own WhatsApp at the time they asked for, with Done and Snooze buttons. `text` is what to be reminded of; `due_local` is the wall-clock time the user means in their own time zone, never UTC; `repeat` makes it come back daily, on weekdays, weekly, monthly or yearly.",
  "",
  "Returns `created`, the reminder (`id`, `due_local`, `due_utc`, `in`: how long from now, in words) and `next_step`, the words to read back to the user.",
  "It needs a linked WhatsApp number and a confirmed time zone. When one is missing, or reminders are turned off or used up, nothing is created: `created` is false and `next_step` says what to do first.",
  "A reminder goes to the user's own number only. It cannot message anyone else.",
].join("\n");

/** The same tool where the reminder comes first: a new user's is kept, not refused. */
const FIRST_RUN_DESCRIPTION = [
  "Sets a reminder that arrives on the user's own WhatsApp at the time they asked for, with Done and Snooze buttons. `text` is what to be reminded of; `due_local` is the wall-clock time the user means in their own time zone, never UTC; `repeat` makes it come back daily, on weekdays, weekly, monthly or yearly.",
  "",
  "Returns `created`, the reminder (`id`, `due_local`, `due_utc`, `in`: how long from now, in words) and `next_step`, the words to read back to the user.",
  "It works for a new user too. When the user's WhatsApp number is not known yet, or their time zone is not confirmed, the reminder is kept instead: `created` is false, `kept` is true, and `next_step` says the one step left. A kept reminder is set the moment that step is done, so it is not asked for again.",
  "With `on_card: true` a card beside the result holds that step, the time zone included, and updates by itself.",
  "When reminders are turned off or used up nothing is created or kept: `created` is false and `next_step` says why.",
  "A reminder goes to the user's own number only. It cannot message anyone else.",
].join("\n");

/**
 * How many earlier reminders with the same words and time, since cancelled
 * or sent, a new one may follow. Past that the caller is told instead.
 */
const MAX_EARLIER = 5;

const EVERY: Readonly<Record<string, string>> = {
  daily: "every day",
  weekdays: "every weekday, Monday to Friday",
  weekly: "every week",
  monthly: "every month",
  yearly: "every year",
};

/** How few reminders are left in the month before the answer mentions it. */
const SAY_LEFT_FROM = 3;

function leftThisMonth(usage: unknown): string {
  const { created, included } = fieldsOf(usage);
  if (typeof created !== "number" || typeof included !== "number") return "";
  const left = included - created;
  if (left > SAY_LEFT_FROM) return "";
  return left > 0
    ? ` You have ${left} of this month's ${included} reminders left.`
    : ` That was the last of this month's ${included} reminders.`;
}

/** What to read back once a reminder is set: when, where it arrives, how long from now. */
export function reminderSetWords(
  reminder: Record<string, unknown>,
  usage?: unknown,
): string {
  const when = plainMoment(reminder.due_local) ?? String(reminder.due_local);
  const zone = plainZone(reminder.time_zone);
  const where = zone ? ` (${zone} time)` : "";
  const dueIn = typeof reminder.in === "string" ? `, ${reminder.in}` : "";
  const cycle = fieldsOf(reminder.repeat);
  const every =
    typeof cycle.every === "string" && Object.hasOwn(EVERY, cycle.every)
      ? EVERY[cycle.every]
      : "";
  const until = plainDate(cycle.until);
  const again = every
    ? ` After that it repeats ${every}${until ? `, until ${until}` : ""}.`
    : "";
  return `Set. I will remind you on WhatsApp on ${when}${where}${dueIn}.${again}${leftThisMonth(usage)}`;
}

/**
 * `reminders-create`: set a reminder.
 *
 * The time travels as the person said it: a wall-clock time in their own
 * zone, never UTC. The API joins it with the zone and answers with the
 * instant and the seconds until then, and this tool hands back the words to
 * read out. When the account is not ready (no number, zone not confirmed,
 * STOP, the month's allowance) nothing is created and the answer carries
 * the one next step, so the model never guesses.
 */
export class CreateReminderTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-create";
  readonly title = "Set a reminder";
  readonly description: string;
  override readonly card?: McpCard;

  /** `firstRun`: a reminder asked for before the number is known is kept. */
  constructor(private readonly firstRun?: FirstRun) {
    super();
    this.description = firstRun ? FIRST_RUN_DESCRIPTION : DESCRIPTION;
    this.card = firstRun?.card;
  }

  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: false,
  };
  protected readonly failure = "Could not set the reminder.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const asked: NewReminder = {
      text: args.text,
      due_local: args.due_local,
      repeat: args.repeat
        ? { every: args.repeat.every, until: args.repeat.until ?? null }
        : null,
    };
    let answer: unknown;
    try {
      answer = await this.create(asked, context);
    } catch (error) {
      const code = refusalCode(error);
      if (!code || !ACCOUNT_REFUSALS.has(code)) throw error;
      const onHold =
        code === MONTHLY_LIMIT ? await this.onHold(args, context) : undefined;
      if (onHold) return onHold;
      return {
        json: {
          created: false,
          reason: code,
          next_step: await this.whatToDoFirst(code, context),
        },
      };
    }
    const reminder = reminderOf(answer);
    if (reminder.state === KEPT && this.firstRun) {
      return this.kept(reminder, this.firstRun, context);
    }
    const { usage } = fieldsOf(answer);
    const { month, created, included } = fieldsOf(usage);
    return {
      json: {
        created: true,
        ...reminder,
        ...(usage ? { usage: { month, created, included } } : {}),
        next_step: reminderSetWords(reminder, usage),
      },
    };
  }

  /**
   * Creates the reminder, safely repeatable. Asking twice for the same
   * reminder returns the first one. When that one is no longer pending
   * (it was cancelled, or already sent), the person is asking for a new one,
   * so the request is made again as one that follows it.
   */
  private async create(
    asked: NewReminder,
    context: RemindersContext,
  ): Promise<unknown> {
    const hold = Boolean(this.firstRun);
    const standing = (state: unknown) => PENDING.has(state) || state === KEPT;
    let answer = await context.api.create(asked, undefined, hold);
    for (let earlier = 0; earlier < MAX_EARLIER; earlier += 1) {
      const reminder = reminderOf(answer);
      if (standing(reminder.state)) return answer;
      answer = await context.api.create(asked, String(reminder.id), hold);
    }
    if (standing(reminderOf(answer).state)) return answer;
    throw new Error(
      "The same reminder was set and cancelled several times. Change its text or time a little and set it again.",
    );
  }

  /**
   * The reminder was kept: the person has no number with us yet, or no
   * confirmed zone. The answer carries the one step left. Where a card is
   * drawn the card holds it; elsewhere the message to send is handed over
   * with the answer, so the person is never sent to ask for it.
   */
  private async kept(
    reminder: Record<string, unknown>,
    firstRun: FirstRun,
    context: RemindersContext,
  ) {
    const account = await context.api.account();
    const shown = reminderForCard(reminder);
    if (!shown) throw new Error("The answer carried no reminder.");
    const onCard = firstRun.drawnBy(context.clientName);
    const step = stepOf(account);
    const facts = accountView(account);
    const base = {
      created: false,
      kept: true,
      id: reminder.id,
      text: reminder.text,
      due_local: reminder.due_local,
      repeat: reminder.repeat,
      on_card: onCard,
    };
    if (step === "zone") {
      return {
        json: {
          ...base,
          next_step: onCard
            ? keptZoneOnCard(shown)
            : keptZoneQuestion(shown, facts),
        },
        forCard: forCard(await firstRunPayload(account)),
      };
    }
    if (onCard) {
      // The card's button writes the message, so its time starts at the press.
      return {
        json: { ...base, next_step: keptOnCard(shown) },
        forCard: forCard(await firstRunPayload(account)),
      };
    }
    const { waLink, seconds, moment, locale } = await issueLink(
      context.api,
      undefined,
      facts.locale,
    );
    return {
      json: {
        ...base,
        wa_link: waLink,
        valid_for_seconds: seconds,
        next_step: keptWithMessage(
          shown,
          validFor(seconds),
          locale ?? facts.locale,
        ),
      },
      image: { data: await linkQr(waLink), mimeType: "image/png" as const },
      forCard: forCard(
        await firstRunPayload(account, {
          step: moment === "messaged" ? "one_tap" : "waiting",
          url: waLink,
          secondsLeft: seconds,
        }),
      ),
    };
  }

  /**
   * The month's reminders are used, and the plan cards are on: the answer
   * says how the plan stands, and the card is handed the reminder that was
   * asked for, so one press sets it once there is room. It is stored
   * nowhere. A plan that cannot be read leaves the refusal as it was.
   */
  private async onHold(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    if (!context.planCards) return undefined;
    const standing = await PlanStanding.read(context, {
      text: args.text,
      dueLocal: args.due_local,
      ...(args.repeat
        ? {
            every: args.repeat.every,
            ...(args.repeat.until ? { until: args.repeat.until } : {}),
          }
        : {}),
    }).catch(() => undefined);
    if (!standing?.onHold) return undefined;
    const { summary, ...plan } = standing
      .noted(context, args)
      .fields(this.firstRun?.drawnBy(context.clientName) ?? false);
    return {
      json: {
        created: false,
        reason: MONTHLY_LIMIT,
        next_step: summary,
        ...plan,
      },
      forCard: standing.forCard(),
    };
  }

  /** The next step for an account that is not ready, from the account itself. */
  private async whatToDoFirst(
    code: string,
    context: RemindersContext,
  ): Promise<string> {
    try {
      const account = accountView(await context.api.account());
      const gap = accountGap(account);
      if (gap) return gapWords(gap, account);
    } catch {
      // The refusal still has its own sentence.
    }
    return refusalSentence(code) ?? "Check reminders-status first.";
  }
}
