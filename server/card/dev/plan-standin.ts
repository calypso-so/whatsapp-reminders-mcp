import { planPayload, usageMeter } from "../../src/planCard/PlanAnswer.js";
import {
  type KeptReminder,
  PLAN_KEY,
  type UsageMeter,
} from "../../src/planCard/PlanPayload.js";
import { PlanView } from "../PlanView.js";

/**
 * A stand-in for the server's side of the plan, for the previews. Never
 * shipped. It answers with made-up accounts, and what a card is handed is
 * made from them by the server's own code, so a preview shows what the real
 * answer would.
 *
 * A picker above the card chooses how the account stands. Picking shows
 * nothing by itself, as a change on the server would not: the next answer
 * is made from the account picked. So with "On hold" on screen, pressing
 * through to the plan page and then picking "Moved to a paid plan" shows
 * "On again" at the card's next look.
 */

const LINK = "https://reminders.calypso.so/project/billing";
const PLANS = [
  { name: "daily", title: "Daily", monthly: 100, price_usd: 7.99 },
  { name: "hourly", title: "Hourly", monthly: 500, price_usd: 37.99 },
  { name: "nonstop", title: "Nonstop", monthly: 1500, price_usd: 97.99 },
];

/** The first instant of next month in UTC: when the count starts again. */
function nextMonth(): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
  ).toISOString();
}

const usage = (plan: string, created: number, included: number, more = {}) => ({
  month: new Date().toISOString().slice(0, 7),
  created,
  included,
  plan,
  upgrade_url: LINK,
  resets_at: nextMonth(),
  per_month: 45,
  repeats: 2,
  repeat_sends: 38,
  fits: "daily",
  plans: PLANS,
  ...more,
});

const AT_THE_LIMIT = { can_create: false, blocked_reason: "monthly_limit" };

/** `GET /reminders/account`, made up, by how the account stands. */
const ACCOUNTS: Readonly<Record<string, { label: string; account: unknown }>> =
  {
    healthy: {
      label: "Healthy",
      account: {
        usage: usage("free", 6, 10, {
          per_month: 8,
          repeats: 0,
          repeat_sends: 0,
          fits: "free",
        }),
      },
    },
    low: { label: "Running low", account: { usage: usage("free", 8, 10) } },
    limit: {
      label: "At the limit (free)",
      account: { ...AT_THE_LIMIT, usage: usage("free", 10, 10) },
    },
    limit_paid: {
      label: "At the limit (paid)",
      account: {
        ...AT_THE_LIMIT,
        usage: usage("daily", 100, 100, {
          per_month: 240,
          repeats: 8,
          repeat_sends: 232,
          fits: "hourly",
        }),
      },
    },
    moved: {
      label: "Moved to a paid plan",
      account: { usage: usage("daily", 11, 100) },
    },
    nothing: {
      label: "Nothing set",
      account: {
        usage: usage("free", 2, 10, {
          per_month: null,
          repeats: 0,
          repeat_sends: 0,
          fits: null,
        }),
      },
    },
  };

/** The reminder a person asks for in the preview. */
const ASKED: KeptReminder = {
  text: "Call mom",
  dueLocal: "2030-01-01T09:00",
  every: "weekly",
};

export class PlanStandIn {
  readonly view: PlanView;
  private picked: string;

  /** `first`: the account the preview opens on; `log`: where presses are shown. */
  constructor(first: string | undefined, log: (line: string) => void) {
    this.picked = first && Object.hasOwn(ACCOUNTS, first) ? first : "healthy";
    this.view = new PlanView(() => Date.now(), {
      open: (url) => log(`opened: ${url}`),
      say: (text) => log(`said: ${text}`),
      watch: async (report) => {
        if (report.pressed) log(`pressed: ${report.pressed}`);
        return this.result();
      },
    });
  }

  private get account(): unknown {
    return ACCOUNTS[this.picked].account;
  }

  /** Whether every reminder of the month is used on the account picked. */
  get onHold(): boolean {
    return planPayload(this.account, Date.now())?.onHold ?? false;
  }

  /** The line the list would carry. */
  meter(): UsageMeter | undefined {
    return usageMeter(this.account);
  }

  /** A tool result that carries the plan, as the server would make it. */
  result(kept?: KeptReminder): unknown {
    return {
      _meta: { [PLAN_KEY]: planPayload(this.account, Date.now(), kept) },
    };
  }

  /** The answer to a reminder asked for with none left; nothing when there is room. */
  asked(): unknown | undefined {
    return this.onHold ? this.result(ASKED) : undefined;
  }

  /** The picker and the buttons, above the card. */
  controls(buttons: Readonly<Record<string, () => void>>): void {
    const bar = document.createElement("div");
    bar.style.cssText =
      "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px;font:13px system-ui";
    const picker = document.createElement("select");
    picker.setAttribute("aria-label", "Plan");
    for (const [value, { label }] of Object.entries(ACCOUNTS)) {
      picker.append(new Option(label, value, false, value === this.picked));
    }
    picker.addEventListener("change", () => {
      this.picked = picker.value;
    });
    bar.append(picker);
    for (const [label, press] of Object.entries(buttons)) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.style.cssText =
        "font:inherit;padding:6px 10px;border:1px solid #999;border-radius:8px;background:none;color:inherit;cursor:pointer;height:auto";
      button.addEventListener("click", press);
      bar.append(button);
    }
    document.body.prepend(bar);
  }
}
