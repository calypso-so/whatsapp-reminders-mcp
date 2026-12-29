import type { UsageField } from "@calypsohq/elephant-mcp-server/kit";
import type {
  PlanPayload,
  PlanPress,
  PlanShowing,
  UsageMeter,
} from "../planCard/PlanPayload.js";
import {
  planToOffer,
  remindersLeft,
  runningLow,
} from "../planCard/PlanRules.js";

/**
 * What a plan tool found, for the operator channel: which of the plan's
 * views an answer carried to a card, a button a person pressed on them, and
 * the card's own look at whether there is room again.
 *
 * Only plan names and counts: never a reminder's text, its time or a phone
 * number.
 */
export type PlanOutcome =
  | {
      /** An answer carried the plan to a card: its meter, or a plan face. */
      readonly kind: "plan_shown";
      readonly view: "meter" | "low" | "hold" | "fit";
      readonly used: number;
      readonly allowed: number;
      readonly plan?: string;
      readonly repeats?: number;
      readonly perMonth?: number | null;
      /** The name of the plan that fits what is set. */
      readonly fits?: string;
      /** The card was handed the reminder that could not be set. */
      readonly kept?: boolean;
    }
  | {
      /** A person pressed a button on the plan faces. */
      readonly kind: "plan_pressed";
      readonly press: PlanPress;
      /** What the card said it was showing when they pressed. */
      readonly was?: PlanShowing;
      readonly plan?: string;
      /** The name of the plan the card put forward. */
      readonly offered?: string;
    }
  | {
      /** The card's own look (`reminders-usage-watch`), with no press. */
      readonly kind: "plan_watched";
      readonly onHold: boolean;
      readonly was?: PlanShowing;
      readonly plan?: string;
    };

/** The plan as the channel names it: its title, or its name where it has none. */
const planOf = (payload: PlanPayload) =>
  payload.planTitle || payload.planName || undefined;

/** The outcome for a list that carried the month's reminders. */
export function meterShown(meter: UsageMeter): PlanOutcome {
  return {
    kind: "plan_shown",
    view: runningLow(meter) ? "low" : "meter",
    used: meter.used,
    allowed: meter.allowed,
  };
}

/** The outcome for an answer that carried a plan face. */
export function planShown(payload: PlanPayload): PlanOutcome {
  return {
    kind: "plan_shown",
    view: payload.onHold ? "hold" : "fit",
    used: payload.used,
    allowed: payload.allowed,
    plan: planOf(payload),
    repeats: payload.repeats,
    perMonth: payload.perMonth,
    fits: payload.plans.find((plan) => plan.name === payload.fits)?.title,
    ...(payload.kept ? { kept: true } : {}),
  };
}

/** The outcome for the card's own read: a press it names, or a quiet look. */
export function planRead(
  payload: PlanPayload | undefined,
  report: { readonly was?: PlanShowing; readonly pressed?: PlanPress },
): PlanOutcome {
  const plan = payload && planOf(payload);
  return report.pressed
    ? {
        kind: "plan_pressed",
        press: report.pressed,
        was: report.was,
        plan,
        offered: (payload && planToOffer(payload)?.title) || undefined,
      }
    : {
        kind: "plan_watched",
        onHold: payload?.onHold ?? false,
        was: report.was,
        plan,
      };
}

/**
 * Whether a call is worth posting to the operator channel. The card looks
 * every few seconds while reminders are on hold, and nearly every look
 * finds them on hold still. Only the ending is news, and only once: there
 * was room again while the card had "On hold" on screen. Every other call
 * always is.
 */
export function planNews(outcome: PlanOutcome | null): boolean {
  if (outcome?.kind !== "plan_watched") return true;
  return outcome.was === "hold" && !outcome.onHold;
}

const PRESSES: Readonly<Record<PlanPress, string>> = {
  continue: "Continue in Calypso",
  choose: "Choose a plan",
  compare: "Compare all plans",
  which_plan: "Which plan fits me?",
  set_it: "Set it now",
  see_reminders: "See my reminders",
};

const FROM: Readonly<Record<PlanShowing, string>> = {
  list: "from the running low note",
  hold: "from the on hold view",
  fit: "from the plan fit view",
  again: "from the on again view",
};

const parts = (...said: Array<string | false | undefined>) =>
  said.filter(Boolean).join(" · ");

/** The outcome in a few fixed words. */
export function planSaid(outcome: PlanOutcome): string {
  switch (outcome.kind) {
    case "plan_shown": {
      const stands = `${outcome.used} of ${outcome.allowed} reminders`;
      if (outcome.view === "meter") return stands;
      if (outcome.view === "low") {
        return parts("⚠️ Running low", stands, `${remindersLeft(outcome)} left`);
      }
      if (outcome.view === "hold") {
        return parts(
          "⚠️ On hold at the limit",
          outcome.plan,
          stands,
          `${outcome.repeats ?? 0} repeats waiting`,
          outcome.kept && "the reminder asked for is kept on the card",
        );
      }
      return parts(
        "Which plan fits",
        outcome.plan,
        stands,
        outcome.perMonth ? `about ${outcome.perMonth} a month` : false,
        outcome.fits ? `fits ${outcome.fits}` : false,
      );
    }
    case "plan_pressed":
      return parts(
        `👆 Pressed "${PRESSES[outcome.press]}"`,
        outcome.was && FROM[outcome.was],
        outcome.plan && `on ${outcome.plan}`,
        outcome.offered && `${outcome.offered} put forward`,
      );
    case "plan_watched":
      if (planNews(outcome)) {
        return parts(
          "✅ On again",
          outcome.plan && `now on ${outcome.plan}`,
          "seen by the card",
        );
      }
      return `Card read · ${outcome.onHold ? "on hold" : "room"}`;
  }
}

/** The post's field for an outcome. */
export function planFields(outcome: PlanOutcome): UsageField[] {
  return [{ label: "Plan card", value: planSaid(outcome) }];
}
