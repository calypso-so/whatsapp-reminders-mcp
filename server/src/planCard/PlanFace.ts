import { fill, firstRunLocale } from "../firstRun/FirstRunCopy.js";
import type { FirstRunLocale } from "../firstRun/FirstRunPayload.js";
import { LIST_COPY } from "../listCard/ListCopy.js";
import { clockOf, dateOf } from "../listCard/ListDays.js";
import { CardNumbers } from "./CardNumbers.js";
import { PLAN_COPY, type PlanCopy } from "./PlanCopy.js";
import type {
  KeptReminder,
  OfferedPlan,
  PlanPayload,
  PlanPress,
  UsageMeter,
} from "./PlanPayload.js";
import {
  meterShare,
  type PlanStep,
  planMark,
  planToOffer,
  remindersLeft,
  runningLow,
} from "./PlanRules.js";

/** The month's reminders as one line and a bar: "Reminders this month · 6 of 10". */
export type FaceMeter = {
  readonly label: string;
  readonly value: string;
  /** How full the bar is, as a share of 1. */
  readonly share: number;
  /** Few are left: the line and the bar turn amber. */
  readonly low: boolean;
  /** Said under the bar once few are left. */
  readonly note?: string;
  /** The button under the note, which asks which plan fits. */
  readonly ask?: { readonly label: string; readonly say: string };
};

/** One plan, as a row: its name, what it holds and what it costs. */
export type FacePlan = {
  readonly title: string;
  readonly line: string;
  readonly price: string;
  readonly mark?: { readonly text: string; readonly yours: boolean };
  /** It holds less than the person has set. */
  readonly small: boolean;
};

/** A button that leaves for the plan page. */
type Leaves = { readonly label: string; readonly press: PlanPress };

/** Everything a page draws of the plan. The page decides nothing. */
export type PlanFace = {
  readonly step: PlanStep;
  readonly locale: FirstRunLocale;
  readonly product: string;
  readonly chip: string;
  readonly title: string;
  readonly text: string;
  readonly facts: readonly (readonly [label: string, value: string])[];
  /** The bar under the facts. */
  readonly bar?: Pick<FaceMeter, "share" | "low">;
  /** On hold: the one plan put forward. */
  readonly offer?: {
    readonly lead: string;
    readonly plan: FacePlan;
    readonly go: Leaves;
    /** Lays every paid plan side by side, where there is more than one. */
    readonly compare?: string;
  };
  /** Every paid plan, each marked against what the person has set. */
  readonly plans?: {
    readonly rows: readonly FacePlan[];
    readonly go: Leaves;
    /** Back to the one plan put forward. */
    readonly back?: string;
  };
  /** On hold: said when the card keeps the reminder that was asked for. */
  readonly keptNote?: string;
  /** On again: the kept reminder, and the one button. */
  readonly again?: {
    readonly kept?: { readonly text: string; readonly when: string };
    readonly label: string;
    readonly press: PlanPress;
    /** Sent as the person's own next message. */
    readonly say: string;
  };
};

/** What the page itself holds, beside the standing it was handed. */
export type PlanScreen = {
  /** The host's language, as the host gave it. */
  readonly locale: string | undefined;
  /** The paid plans are laid side by side, on the person's press. */
  readonly comparing: boolean;
  /** The plan the person was on while on hold; null when they never were. */
  readonly heldOn: string | null;
  /** The reminder the card keeps, until it is asked for again. */
  readonly kept: KeptReminder | null;
};

/**
 * The meter as a card draws it: on the list card with its note once few are
 * left, on the plan faces as a line and a bar.
 */
export function meterFace(
  meter: UsageMeter,
  locale: string | undefined,
): FaceMeter {
  const copy = PLAN_COPY[firstRunLocale(locale)].meter;
  const numbers = new CardNumbers(locale);
  const low = runningLow(meter);
  const left = remindersLeft(meter);
  return {
    label: copy.label,
    value: fill(copy.usedOf, {
      used: numbers.count(meter.used),
      allowed: numbers.count(meter.allowed),
    }),
    share: meterShare(meter),
    low,
    ...(low
      ? {
          note:
            left === 1
              ? copy.lowOne
              : fill(copy.low, { n: numbers.count(left) }),
          ask: {
            label: copy.whichPlan,
            say: PLAN_COPY[firstRunLocale(locale)].say.whichPlan,
          },
        }
      : {}),
  };
}

/** "Wed, Dec 30, 9:00 AM": the time a kept reminder was asked for. */
function keptWhen(kept: KeptReminder, locale: FirstRunLocale): string {
  const date = dateOf(kept.dueLocal.slice(0, 10), locale);
  return `${date}, ${clockOf(kept.dueLocal, locale)}`;
}

/** "Every day", "Every week, until 2027-03-01": how a kept reminder repeats. */
function keptRepeat(
  kept: KeptReminder,
  locale: FirstRunLocale,
): string | undefined {
  const every = kept.every ? LIST_COPY[locale].every[kept.every] : undefined;
  if (!every || !kept.until) return every;
  return fill(PLAN_COPY[locale].until, { every, until: kept.until });
}

function facePlan(
  plan: OfferedPlan,
  payload: PlanPayload,
  copy: PlanCopy,
  numbers: CardNumbers,
): FacePlan {
  const mark = planMark(plan, payload);
  const line = fill(copy.plan.line, { n: numbers.count(plan.monthly) });
  return {
    title: plan.title,
    line: mark === "small" ? `${line} · ${copy.plan.small}` : line,
    price: fill(copy.plan.price, { price: numbers.usd(plan.priceUsd) }),
    small: mark === "small",
    ...(mark === "fits"
      ? { mark: { text: copy.plan.fits, yours: false } }
      : mark === "yours"
        ? { mark: { text: copy.plan.yours, yours: true } }
        : {}),
  };
}

/**
 * The plan as a page draws it: on hold at the limit, which plan fits, or on
 * again, in the person's language and with their numbers.
 */
export function planFace(
  payload: PlanPayload,
  step: PlanStep,
  screen: PlanScreen,
): PlanFace {
  const locale = firstRunLocale(screen.locale);
  const copy = PLAN_COPY[locale];
  const numbers = new CardNumbers(screen.locale);
  const meter = meterFace(payload, screen.locale);
  const bar = { share: meter.share, low: meter.low };
  const allowed = numbers.count(payload.allowed);
  const offered = planToOffer(payload);
  const row = (plan: OfferedPlan) => facePlan(plan, payload, copy, numbers);
  const base = { step, locale, product: LIST_COPY[locale].product };
  // Every paid plan, with the button that leaves to choose one.
  const plans =
    payload.plans.length > 0
      ? {
          rows: payload.plans.map(row),
          go: {
            label:
              offered && offered.name === payload.fits
                ? fill(copy.fit.choose, { plan: offered.title })
                : copy.fit.seePlans,
            press: "choose" as const,
          },
        }
      : undefined;

  if (step === "hold") {
    return {
      ...base,
      chip: copy.hold.chip,
      title: copy.hold.title,
      text: fill(copy.hold.text, { allowed }),
      facts: [
        ...(payload.repeats > 0
          ? [[copy.hold.repeats, numbers.count(payload.repeats)] as const]
          : []),
        [copy.hold.resets, numbers.day(payload.resetsAtMs)],
      ],
      ...(screen.comparing && plans
        ? { plans: { ...plans, back: copy.hold.back } }
        : offered
          ? {
              offer: {
                lead: copy.hold.lead,
                plan: row(offered),
                go: { label: copy.hold.continue, press: "continue" as const },
                ...(payload.plans.length > 1
                  ? { compare: copy.hold.compare }
                  : {}),
              },
            }
          : {}),
      ...(screen.kept ? { keptNote: copy.hold.kept } : {}),
    };
  }

  if (step === "again") {
    const { kept } = screen;
    const moved =
      payload.planTitle &&
      screen.heldOn !== null &&
      screen.heldOn !== payload.planName;
    const when = kept ? keptWhen(kept, locale) : "";
    const repeat = kept ? keptRepeat(kept, locale) : undefined;
    return {
      ...base,
      chip: copy.again.chip,
      title: copy.again.title,
      text: moved
        ? fill(copy.again.onPlan, { plan: payload.planTitle, allowed })
        : fill(copy.again.same, { allowed }),
      facts: [[meter.label, meter.value]],
      bar,
      again: kept
        ? {
            kept: {
              text: kept.text,
              when: repeat ? `${when} · ${repeat}` : when,
            },
            label: copy.again.set,
            press: "set_it",
            say: fill(repeat ? copy.say.setItRepeat : copy.say.setIt, {
              text: kept.text,
              when,
              ...(repeat ? { repeat } : {}),
            }),
          }
        : {
            label: copy.again.see,
            press: "see_reminders",
            say: LIST_COPY[locale].say.upcoming,
          },
    };
  }

  const { perMonth, repeats, repeatSends } = payload;
  const used = numbers.count(payload.used);
  return {
    ...base,
    chip: payload.planTitle
      ? fill(copy.fit.chip, { plan: payload.planTitle })
      : copy.fit.chipFree,
    title:
      perMonth === null
        ? copy.fit.noneTitle
        : fill(copy.fit.title, { n: numbers.count(perMonth) }),
    text:
      perMonth === null
        ? fill(copy.fit.noneText, { used, allowed })
        : // The repeats are named only when they are most of the story.
          repeats > 0 && repeatSends > 1
          ? fill(repeats === 1 ? copy.fit.textOne : copy.fit.text, {
              repeats: numbers.count(repeats),
              sends: numbers.count(repeatSends),
            })
          : copy.fit.textNoRepeats,
    facts: [
      [copy.fit.includes, allowed],
      [copy.fit.used, used],
    ],
    bar,
    ...(plans ? { plans } : {}),
  };
}
