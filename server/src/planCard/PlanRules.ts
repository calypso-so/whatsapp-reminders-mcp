import {
  LOW_FROM,
  type OfferedPlan,
  type PlanPayload,
  type PlanShowing,
  type UsageMeter,
} from "./PlanPayload.js";

/**
 * How a card reads the plan. Pure, and compiled into the pages.
 *
 * The API decides what is used, what is on hold and which plan fits; these
 * rules only decide how that is drawn: when the meter turns, how each plan
 * is marked, which one is put forward, and how long the card keeps looking
 * for room.
 */

/** How full the meter is, as a share of 1, never past it. */
export function meterShare(meter: UsageMeter): number {
  return meter.allowed > 0 ? Math.min(1, meter.used / meter.allowed) : 0;
}

/** Reminders still to use this month. */
export function remindersLeft(meter: UsageMeter): number {
  return Math.max(0, meter.allowed - meter.used);
}

/** Few are left, and some still are: the moment to say so. */
export function runningLow(meter: UsageMeter): boolean {
  return meterShare(meter) >= LOW_FROM && remindersLeft(meter) > 0;
}

/** How a plan stands beside what the person has set. */
export type PlanMark = "yours" | "fits" | "small" | "none";

export function planMark(plan: OfferedPlan, payload: PlanPayload): PlanMark {
  if (plan.name === payload.planName) return "yours";
  if (plan.name === payload.fits) return "fits";
  // Too small is said of a number that is known, never guessed.
  if (payload.perMonth !== null && plan.monthly < payload.perMonth) {
    return "small";
  }
  return "none";
}

/**
 * The plan to put forward: the one that fits, when it is a step up; else
 * the smallest one with more reminders than the person has now. None when
 * they are already on the largest.
 */
export function planToOffer(payload: PlanPayload): OfferedPlan | null {
  const bigger = payload.plans.filter(
    (plan) => plan.name !== payload.planName && plan.monthly > payload.allowed,
  );
  return bigger.find((plan) => plan.name === payload.fits) ?? bigger[0] ?? null;
}

/** Where the plan faces can stand: on hold, which plan fits, on again. */
export type PlanStep = Exclude<PlanShowing, "list">;

/**
 * Which step a new standing brings, given the one on screen. Reminders that
 * were on hold and no longer are have room again: that is said once, on a
 * face of its own.
 */
export function nextPlanStep(
  showing: PlanStep | null,
  payload: PlanPayload,
): PlanStep {
  if (payload.onHold) return "hold";
  return showing === "hold" || showing === "again" ? "again" : "fit";
}

/** How often the card looks while it waits for room. */
export const WATCH_EVERY_MS = 10_000;
/** How long it keeps looking after the person went to choose a plan. */
export const WATCH_FOR_MS = 15 * 60_000;
/** A standing older than this when it is drawn is looked at again, once. */
export const STALE_AFTER_MS = 2 * 60_000;

/**
 * Whether the card should look again. It looks only while on hold, and only
 * for a while after the person left for the plan page: a card left open for
 * a day asks the server nothing.
 */
export function shouldWatch(
  showing: PlanStep | null,
  leftForPlansAtMs: number | null,
  nowMs: number,
): boolean {
  if (showing !== "hold" || leftForPlansAtMs === null) return false;
  return nowMs - leftForPlansAtMs < WATCH_FOR_MS;
}

/** Whether a standing on hold is old enough, when drawn, to be looked at again. */
export function staleHold(payload: PlanPayload, nowMs: number): boolean {
  return payload.onHold && nowMs - payload.serverNowMs > STALE_AFTER_MS;
}
