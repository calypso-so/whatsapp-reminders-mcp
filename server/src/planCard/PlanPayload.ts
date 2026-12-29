/**
 * What a card is handed about the month's reminders and the plan, and how
 * it reads it.
 *
 * Two things travel: the meter, a line on the list card that says how many
 * of the month's reminders are used; and the plan's standing, which the plan
 * faces draw (on hold at the limit, which plan fits, on again). Shared by
 * the server and the pages, so it imports nothing and the two cannot drift.
 */

/** The key the plan's standing travels under in a result's `_meta`. */
export const PLAN_KEY = "plan";

/** The tool a person's question about their reminders or plan is answered by. */
export const USAGE_TOOL = "reminders-usage";
/** The card's own look at the plan, while it waits for room. */
export const USAGE_WATCH_TOOL = "reminders-usage-watch";

/** The buttons of the plan faces, as the card names a press to the server. */
export const PLAN_PRESSES = [
  "continue",
  "choose",
  "compare",
  "which_plan",
  "set_it",
  "see_reminders",
] as const;
export type PlanPress = (typeof PLAN_PRESSES)[number];

/** What the card may say it was showing: the list, or one of the plan faces. */
export const PLAN_SHOWING = ["list", "hold", "fit", "again"] as const;
export type PlanShowing = (typeof PLAN_SHOWING)[number];

/** What the card tells the server of itself when it reads the plan. */
export type PlanReport = {
  readonly was?: PlanShowing;
  readonly pressed?: PlanPress;
};

/** From this share of the month's reminders on, the meter says so. */
export const LOW_FROM = 0.8;

/** The reminders of one month: a line on the list card. */
export type UsageMeter = {
  readonly used: number;
  /** What the plan includes in a month. */
  readonly allowed: number;
};

export type OfferedPlan = {
  /** The plan as the API names it: `daily`. */
  readonly name: string;
  /** The name a person reads: `Daily`. */
  readonly title: string;
  /** Reminders in a month. */
  readonly monthly: number;
  readonly priceUsd: number;
};

/**
 * A reminder asked for with none left this month. It was not set and is
 * stored nowhere: it travels to the card with the answer, so the card can
 * ask for it again on one press once there is room.
 */
export type KeptReminder = {
  readonly text: string;
  /** The wall-clock time the person asked for, `YYYY-MM-DDTHH:MM`. */
  readonly dueLocal: string;
  /** How it repeats, when it does: `daily`, `weekly`… */
  readonly every?: string;
  /** The last day it repeats, `YYYY-MM-DD`, when one was given. */
  readonly until?: string;
};

export type PlanPayload = {
  readonly v: 1;
  /** The server's clock when this was written. */
  readonly serverNowMs: number;
  /** Where the plan is chosen, in Calypso. */
  readonly link: string;
  /** True when every reminder of the month is used: new ones are on hold. */
  readonly onHold: boolean;
  /** The current plan as the API names it. */
  readonly planName: string;
  /** Its name as a person reads it; empty for the plan nobody pays for. */
  readonly planTitle: string;
  readonly used: number;
  readonly allowed: number;
  /** When the month's count starts again. */
  readonly resetsAtMs: number;
  /** What is set now sends this many a month; null when nothing is set. */
  readonly perMonth: number | null;
  /** How many of the reminders that are set repeat. */
  readonly repeats: number;
  /** How many times a month those repeats alone send. */
  readonly repeatSends: number;
  /** The name of the plan that covers `perMonth`, or null when it is not known. */
  readonly fits: string | null;
  /** The paid plans, smallest first. */
  readonly plans: readonly OfferedPlan[];
  readonly kept?: KeptReminder;
};

type Fields = Record<string, unknown>;

function record(value: unknown): Fields | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : null;
}

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function moment(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

const DUE_LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The meter as it travels, or null when it is not one. */
export function readUsageMeter(value: unknown): UsageMeter | null {
  const found = record(value);
  if (!found || !count(found.used) || !count(found.allowed)) return null;
  return { used: found.used, allowed: found.allowed };
}

function plan(value: unknown): OfferedPlan | null {
  const found = record(value);
  if (
    !found ||
    typeof found.name !== "string" ||
    typeof found.title !== "string" ||
    !count(found.monthly) ||
    typeof found.priceUsd !== "number" ||
    !(found.priceUsd >= 0)
  ) {
    return null;
  }
  return {
    name: found.name,
    title: found.title,
    monthly: found.monthly,
    priceUsd: found.priceUsd,
  };
}

/** The reminder a card keeps, or null when what travelled is not one. */
function kept(value: unknown): KeptReminder | null {
  const found = record(value);
  if (
    !found ||
    typeof found.text !== "string" ||
    !found.text.trim() ||
    typeof found.dueLocal !== "string" ||
    !DUE_LOCAL.test(found.dueLocal)
  ) {
    return null;
  }
  const every = typeof found.every === "string" ? found.every : undefined;
  const until =
    typeof found.until === "string" && DATE.test(found.until)
      ? found.until
      : undefined;
  return {
    text: found.text,
    dueLocal: found.dueLocal,
    ...(every ? { every } : {}),
    ...(every && until ? { until } : {}),
  };
}

/**
 * The plan's standing inside a tool result, or null when the result carries
 * none that can be trusted: a host that kept `_meta` back, an older server,
 * a shape this card does not know.
 */
export function readPlanPayload(result: unknown): PlanPayload | null {
  const found = record(record(record(result)?._meta)?.[PLAN_KEY]);
  if (found?.v !== 1) return null;
  if (typeof found.link !== "string" || !found.link.startsWith("https://")) {
    return null;
  }
  if (
    !moment(found.serverNowMs) ||
    !moment(found.resetsAtMs) ||
    typeof found.onHold !== "boolean" ||
    typeof found.planName !== "string" ||
    typeof found.planTitle !== "string" ||
    !count(found.used) ||
    !count(found.allowed) ||
    !(found.perMonth === null || count(found.perMonth)) ||
    !count(found.repeats) ||
    !count(found.repeatSends) ||
    !(found.fits === null || typeof found.fits === "string") ||
    !Array.isArray(found.plans)
  ) {
    return null;
  }
  const plans = found.plans.map(plan);
  if (plans.some((one) => one === null)) return null;
  const reminder = kept(found.kept);
  return {
    v: 1,
    serverNowMs: found.serverNowMs,
    link: found.link,
    onHold: found.onHold,
    planName: found.planName,
    planTitle: found.planTitle,
    used: found.used,
    allowed: found.allowed,
    resetsAtMs: found.resetsAtMs,
    perMonth: found.perMonth,
    repeats: found.repeats,
    repeatSends: found.repeatSends,
    fits: found.fits,
    plans: plans as OfferedPlan[],
    ...(reminder ? { kept: reminder } : {}),
  };
}
