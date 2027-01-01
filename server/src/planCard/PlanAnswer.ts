import { plainDate } from "../plainTime.js";
import type {
  KeptReminder,
  OfferedPlan,
  PlanPayload,
  UsageMeter,
} from "./PlanPayload.js";
import { planToOffer } from "./PlanRules.js";

/**
 * The cards' part of the plan, made from what the API answered. Pure: the
 * account and a clock in, the payload and the one line to say out.
 *
 * The API counts and decides: how many reminders are used, whether new ones
 * are on hold, what is set for the month ahead and the plan it fits. Nothing
 * here works any of that out again; it only turns the answer into what a
 * card is handed.
 */

type Fields = Record<string, unknown>;

function record(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** An ISO moment as milliseconds, or null when it is not one. */
function moment(value: unknown): number | null {
  const ms = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}

/** The API's word for an account whose month is used up. */
export const MONTHLY_LIMIT = "monthly_limit";

/**
 * The account's `usage`, for an account whose team is on the reminders
 * line: only there is a plan to show. Anyone else has none.
 */
function planUsage(account: unknown): Fields | undefined {
  const usage = record(record(account).usage);
  return text(usage.plan) && count(usage.included) ? usage : undefined;
}

/**
 * The meter for the list card, from the account. None for an account with
 * no plan of the reminders line: its list then stays as it was.
 */
export function usageMeter(account: unknown): UsageMeter | undefined {
  const usage = planUsage(account);
  return usage
    ? { used: count(usage.created), allowed: count(usage.included) }
    : undefined;
}

function offeredPlan(value: unknown): OfferedPlan | null {
  const plan = record(value);
  const name = text(plan.name);
  const title = text(plan.title);
  if (!name || !title || !count(plan.monthly)) return null;
  if (typeof plan.price_usd !== "number" || !(plan.price_usd >= 0)) return null;
  return {
    name,
    title,
    monthly: count(plan.monthly),
    priceUsd: plan.price_usd,
  };
}

/**
 * The API's upgrade page, asked to open on its plan chooser
 * (`manage=plans`). The page is the API's own: only the ask is added, and
 * the page opens the chooser for a person who may change the plan.
 */
export function chooserLink(link: string): string {
  try {
    const url = new URL(link);
    url.searchParams.set("manage", "plans");
    return url.toString();
  } catch {
    return link;
  }
}

/**
 * The plan's standing for a card, from the account. None for an account
 * with no plan of the reminders line, or whose answer names no plan page or
 * no day the count starts again: an older API, which has no plan to show.
 *
 * `kept` is the reminder asked for with none left, when that is why the
 * plan is shown: it goes to the card and is stored nowhere.
 */
export function planPayload(
  account: unknown,
  nowMs: number,
  kept?: KeptReminder,
): PlanPayload | undefined {
  const usage = planUsage(account);
  const resetsAtMs = moment(usage?.resets_at);
  const stated = text(usage?.upgrade_url);
  if (!usage || !resetsAtMs || !stated.startsWith("https://")) return undefined;
  const link = chooserLink(stated);
  const plans = (Array.isArray(usage.plans) ? usage.plans : [])
    .map(offeredPlan)
    .filter((plan): plan is OfferedPlan => plan !== null);
  const planName = text(usage.plan);
  return {
    v: 1,
    serverNowMs: nowMs,
    link,
    onHold: record(account).blocked_reason === MONTHLY_LIMIT,
    planName,
    planTitle: plans.find((plan) => plan.name === planName)?.title ?? "",
    used: count(usage.created),
    allowed: count(usage.included),
    resetsAtMs,
    perMonth: count(usage.per_month) || null,
    repeats: count(usage.repeats),
    repeatSends: count(usage.repeat_sends),
    fits: text(usage.fits) || null,
    plans,
    ...(kept ? { kept } : {}),
  };
}

/** "1 January 2027": the day of an instant in UTC, where the month is counted. */
function day(ms: number): string {
  const date = new Date(ms).toISOString().slice(0, 10);
  return plainDate(date) ?? date;
}

/**
 * The one line to say with the plan faces: where the month stands, and
 * nothing a card shows row by row.
 */
export function planSummary(payload: PlanPayload): string {
  const { used, allowed, perMonth, repeats, plans, fits } = payload;
  if (payload.onHold) {
    const opening = payload.kept
      ? `Not set: all ${allowed} of this month's reminders are used.`
      : `New reminders are on hold: all ${allowed} of this month's reminders are used.`;
    const waiting =
      repeats === 1
        ? " 1 repeat waits until then."
        : repeats > 1
          ? ` ${repeats} repeats wait until then.`
          : "";
    const sooner = planToOffer(payload) ? ", or at once on a bigger plan" : "";
    return `${opening} What is already set once still arrives. The count starts again by itself on ${day(payload.resetsAtMs)}${sooner}.${waiting}`;
  }
  const stands = `${used} of ${allowed} of this month's reminders are used.`;
  if (!perMonth || !fits) return stands;
  const ahead = `What is set now sends about ${perMonth} a month`;
  // The plan that fits may be the one they have, which is not on offer.
  if (fits === payload.planName)
    return `${stands} ${ahead}, and the plan covers it.`;
  const fitting = plans.find((plan) => plan.name === fits);
  return fitting
    ? `${stands} ${ahead}: ${fitting.title} is the plan that fits.`
    : stands;
}
