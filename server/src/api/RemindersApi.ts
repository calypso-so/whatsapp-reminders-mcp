import { createHash } from "node:crypto";
import {
  CalypsoApiClient,
  type CalypsoApiConfig,
  type CalypsoRequest,
} from "@calypsohq/elephant-mcp-server/kit";

/** How a reminder recurs, as the API takes it. */
export type Repeat = {
  readonly every: "daily" | "weekdays" | "weekly" | "monthly" | "yearly";
  readonly until?: string | null;
};

export type NewReminder = {
  readonly text: string;
  readonly due_local: string;
  readonly repeat: Repeat | null;
};

/** Any of the three; `repeat: null` makes the reminder a one-off. */
export type ReminderChanges = {
  readonly text?: string;
  readonly due_local?: string;
  readonly repeat?: Repeat | null;
};

export type LinkLocale = "en" | "es" | "pt";

/** The API takes keys of 128 characters at most. */
const IDEMPOTENCY_KEY_MAX = 128;

/**
 * The key that makes creating a reminder safe to repeat: the same caller
 * asking for the same reminder gets the one already made, not a second one.
 *
 * It is made of the caller's own key and the reminder asked for, so two
 * callers can never share one, whatever the API scopes keys by. `after`
 * names an earlier reminder with the same words and time that is no longer
 * pending (cancelled, say): asking again then means a new one.
 */
export function idempotencyKey(
  apiKey: string | undefined,
  reminder: NewReminder,
  after?: string,
): string {
  const asked = JSON.stringify([
    reminder.text,
    reminder.due_local,
    reminder.repeat?.every ?? null,
    reminder.repeat?.until ?? null,
  ]);
  const digest = createHash("sha256")
    .update(apiKey ?? "")
    .update("\n")
    .update(asked)
    .digest("hex");
  return `rm-${digest}${after ? `-${after}` : ""}`.slice(
    0,
    IDEMPOTENCY_KEY_MAX,
  );
}

/**
 * The Calypso API's reminders routes (`/v1/reminders/*`), as one caller.
 *
 * The API decides everything: whose reminders these are (the key carries the
 * team and the person), what the key may do, when a reminder is due and
 * whether it may be created. It answers in facts and codes. This class only
 * says which route a request goes to; the words are written elsewhere.
 */
export class RemindersApi {
  private readonly client: CalypsoApiClient;

  constructor(private readonly config: CalypsoApiConfig) {
    this.client = new CalypsoApiClient(config);
  }

  /** Whether a number is linked, the zone, the month's usage, and what blocks a new reminder. */
  account(): Promise<unknown> {
    return this.send("GET", "/reminders/account");
  }

  /**
   * The account with the month ahead in its `usage`: what is set now sends
   * a month, the plan that covers it and the plans on offer. Asked for by
   * name because it costs the API one more read; only a caller that shows
   * the plan asks.
   */
  accountWithPlan(): Promise<unknown> {
    return this.send("GET", "/reminders/account?plan=1");
  }

  /** A link the person sends from their own WhatsApp. The same one while it is live. */
  link(locale?: LinkLocale): Promise<unknown> {
    return this.send(
      "POST",
      "/reminders/account/link",
      locale ? { locale } : {},
    );
  }

  /** Saves the zone the person said yes to. */
  setTimeZone(timeZone: string, confirmedByUser: boolean): Promise<unknown> {
    return this.send("PUT", "/reminders/account/time-zone", {
      time_zone: timeZone,
      confirmed_by_user: confirmedByUser,
    });
  }

  list(show?: "upcoming" | "recent"): Promise<unknown> {
    return this.send("GET", `/reminders${show ? `?show=${show}` : ""}`);
  }

  /**
   * Creates a reminder; `after` is an earlier, no longer pending one with the
   * same words and time. With `hold`, an account that has no number or no
   * confirmed zone yet gets the reminder kept instead of a refusal, where the
   * API keeps reminders.
   */
  create(
    reminder: NewReminder,
    after?: string,
    hold = false,
  ): Promise<unknown> {
    return this.send(
      "POST",
      "/reminders",
      hold ? { ...reminder, hold: true } : reminder,
      {
        "Idempotency-Key": idempotencyKey(this.config.apiKey, reminder, after),
      },
    );
  }

  update(id: string, changes: ReminderChanges): Promise<unknown> {
    return this.send("PATCH", RemindersApi.one(id), changes);
  }

  cancel(id: string): Promise<unknown> {
    return this.send("DELETE", RemindersApi.one(id));
  }

  private static one(id: string): string {
    return `/reminders/${encodeURIComponent(id)}`;
  }

  private send(
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
    path: string,
    body?: unknown,
    headers?: Readonly<Record<string, string>>,
  ): Promise<unknown> {
    return this.client.request<unknown>(path, {
      // The kit's client names three methods in its type and hands whichever
      // it is given to fetch, so PUT and DELETE travel the same road: one
      // bearer header, one reading of the API's errors. tests/tools.test.mjs
      // holds it to that.
      method: method as CalypsoRequest["method"],
      ...(body === undefined ? {} : { body }),
      ...(headers ? { headers } : {}),
    });
  }
}
