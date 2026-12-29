import type { PlanOutcome } from "./PlanOutcome.js";

/**
 * What a tool found, for the operator channel, beside the caller's own
 * inputs. A tool that says nothing here is reported exactly as it was
 * before there were outcomes.
 */
export type ToolOutcome = PlanOutcome;

/** The key a call's outcome travels under, beside the caller's own inputs. */
export const OUTCOME: unique symbol = Symbol("reminders.outcome");

/**
 * Keeps each call's outcome from the tool to the post, keyed by the call's
 * own input object, which the tool and the report both receive. Recording
 * never fails a call, and a call that recorded nothing is reported exactly
 * as it was before.
 */
export class ToolOutcomes {
  private readonly byCall = new WeakMap<object, ToolOutcome>();

  record(call: unknown, outcome: ToolOutcome): void {
    try {
      if (call && typeof call === "object") this.byCall.set(call, outcome);
    } catch {
      // A note for the operator channel must never break the tool.
    }
  }

  /** The call's inputs with its outcome attached, or the inputs untouched. */
  attach(call: unknown): unknown {
    try {
      if (!call || typeof call !== "object") return call;
      const outcome = this.byCall.get(call);
      return outcome ? { ...call, [OUTCOME]: outcome } : call;
    } catch {
      return call;
    }
  }
}

/** The outcome a report carries, if its tool recorded one. */
export function outcomeOf(args: unknown): ToolOutcome | null {
  if (!args || typeof args !== "object") return null;
  const outcome = (args as { [OUTCOME]?: ToolOutcome })[OUTCOME];
  return outcome && typeof outcome === "object" ? outcome : null;
}
