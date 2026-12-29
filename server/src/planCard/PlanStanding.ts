import type { ToolOutput } from "@calypsohq/elephant-mcp-server/kit";
import { planShown } from "../notices/PlanOutcome.js";
import { fieldsOf, type RemindersContext } from "../tools/RemindersTool.js";
import { planPayload, planSummary, usageMeter } from "./PlanAnswer.js";
import {
  type KeptReminder,
  PLAN_KEY,
  type PlanPayload,
  type UsageMeter,
} from "./PlanPayload.js";

/**
 * How the person's month and plan stand, read once and worded for whoever
 * asked: the model, and the card beside it.
 *
 * Every tool that speaks of the plan (the usage tool, the card's own look,
 * the list, and a reminder asked for with none left) answers through this,
 * so they cannot say different things. It is also the only reader that asks
 * the API for the month ahead, which costs the API a read more than the
 * account alone: every other caller reads the account as it always did.
 */
export class PlanStanding {
  private constructor(
    private readonly account: unknown,
    /** Absent for an account with no plan of the reminders line. */
    readonly payload: PlanPayload | undefined,
  ) {}

  /** `kept`: the reminder asked for with none left, for the card to keep. */
  static async read(
    context: RemindersContext,
    kept?: KeptReminder,
    nowMs: number = Date.now(),
  ): Promise<PlanStanding> {
    const account = await context.api.accountWithPlan();
    return new PlanStanding(account, planPayload(account, nowMs, kept));
  }

  /** The plan's standing when every reminder of the month is used; else nothing. */
  get onHold(): PlanPayload | undefined {
    return this.payload?.onHold ? this.payload : undefined;
  }

  /** The month's reminders as the list card's line. */
  get meter(): UsageMeter | undefined {
    return usageMeter(this.account);
  }

  /** The month's numbers as the API gave them. */
  get usage(): unknown {
    return fieldsOf(this.account).usage ?? null;
  }

  /** What this answer carried to the card, for the operator channel. */
  noted(context: RemindersContext, call: unknown): this {
    if (this.payload) context.outcomes?.record(call, planShown(this.payload));
    return this;
  }

  /**
   * What an answer says of the plan: the one line to say, whether a card
   * beside it shows the rest (`onCard`: the caller's app is one seen drawing
   * that card), and the API's own numbers. An account with no plan of the
   * reminders line gets the API's numbers as they came.
   */
  fields(onCard: boolean): Record<string, unknown> {
    const { payload, usage } = this;
    if (!payload) return { usage };
    return {
      summary: planSummary(payload),
      on_card: onCard,
      on_hold: payload.onHold,
      change_plan_at: payload.link,
      usage,
    };
  }

  /** The card's part of the answer. */
  forCard(): Record<string, unknown> | undefined {
    return this.payload ? { [PLAN_KEY]: this.payload } : undefined;
  }

  /** The whole answer of a tool that only speaks of the plan. */
  output(onCard: boolean): ToolOutput {
    const forCard = this.forCard();
    return { json: this.fields(onCard), ...(forCard ? { forCard } : {}) };
  }
}
