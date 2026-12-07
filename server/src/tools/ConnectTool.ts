import type { ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { accountGap, confirmButton, gapWords } from "../accountStep.js";
import type { LinkLocale } from "../api/RemindersApi.js";
import { WRITE } from "../groups.js";
import { linkQr } from "../link/LinkQr.js";
import {
  CHANGES_IDEMPOTENT,
  fieldsOf,
  type RemindersContext,
  RemindersTool,
  textOrNull,
} from "./RemindersTool.js";
import { accountView } from "./StatusTool.js";

const LOCALES = ["en", "es", "pt"] as const;

const inputSchema = {
  language: z
    .enum(LOCALES)
    .optional()
    .describe(
      "The language the user is writing in: `en`, `es` or `pt`. It decides the language of the message written for them and of what they get on WhatsApp. Leave it out for English or when unsure.",
    ),
  change_number: z
    .boolean()
    .optional()
    .describe(
      "True only when a number is already linked and the user asks to move their reminders to a different WhatsApp number. Otherwise leave it out.",
    ),
};

/** "15 minutes", "1 minute", "40 seconds": how long a link is good for. */
export function validFor(seconds: number): string {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** What to say with a link, by where the person is in the two steps. */
export function linkWords(
  moment: "issued" | "messaged",
  seconds: number,
  button: string,
): string {
  if (moment === "messaged") {
    return `Your message arrived. Now open WhatsApp and tap "${button}" in the reply. Then come back here and tell me it is done.`;
  }
  return `Open this link on your phone, or scan the QR code with your phone's camera. WhatsApp opens with a message already written: press send, then tap "${button}" in the reply. The link is good for ${validFor(seconds)}. Come back here and tell me when it is done. You do not need to type a phone number or a code.`;
}

/**
 * `reminders-connect`: link the person's own WhatsApp number.
 *
 * Person-first: nothing is sent to a number someone typed. The person gets a
 * link that opens WhatsApp with one message already written, sends it from
 * their own phone, and taps a button in the reply. That message proves the
 * number and is their opt-in. This tool only hands over the link, as text
 * for a phone and as a picture for a laptop, and the words to say with it.
 * It has no input that could carry a phone number or a code.
 */
export class ConnectTool extends RemindersTool<typeof inputSchema> {
  readonly name = "reminders-connect";
  readonly title = "Connect WhatsApp";
  readonly description = [
    "Links the user's own WhatsApp number, so reminders have somewhere to arrive. Returns a QR code as an image and `wa_link`, the same link as text: both open WhatsApp with a message already written to the reminders number. The user presses send, then taps the button in the reply that turns reminders on. `valid_for_seconds` is how long the link works, and `next_step` is the words to say.",
    "",
    "Use it when reminders-status says no number is linked, or when the user asks to connect WhatsApp. Show the image and the link, and say `next_step` as written. Never ask the user for a phone number or a code, and never ask them to type the message themselves: the link carries it.",
    "When the user says they are done, call reminders-status, not this tool. Called again while a link is live, it returns the same link with the seconds left.",
    "When a number is already linked it says so and returns no link, unless `change_number` is true because the user asked to move their reminders to another number.",
  ].join("\n");
  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = CHANGES_IDEMPOTENT;
  protected readonly failure = "Could not make the WhatsApp link.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const account = accountView(await context.api.account());
    if (accountGap(account) === "reminders_disabled") {
      return {
        json: {
          state: "unavailable",
          next_step: gapWords("reminders_disabled"),
        },
      };
    }
    if (account.linked && args.change_number !== true) {
      return { json: ConnectTool.alreadyLinked(account) };
    }

    const locale = ConnectTool.locale(args.language, account.locale);
    const link = fieldsOf(await context.api.link(locale));
    const waLink = textOrNull(link.wa_link);
    if (!waLink?.startsWith("https://wa.me/")) {
      throw new Error("The answer carried no WhatsApp link.");
    }
    const seconds =
      typeof link.valid_for_seconds === "number" && link.valid_for_seconds > 0
        ? Math.floor(link.valid_for_seconds)
        : 0;
    if (seconds === 0) throw new Error("The link has already run out.");
    const moment = link.state === "messaged" ? "messaged" : "issued";
    await context.log.event("info", "WhatsApp link shown.", {
      tool: this.name,
      state: moment,
      seconds,
    });
    return {
      json: {
        state:
          moment === "messaged" ? "waiting_for_button" : "waiting_for_message",
        wa_link: waLink,
        valid_for_seconds: seconds,
        next_step: linkWords(moment, seconds, confirmButton(locale)),
      },
      image: { data: await linkQr(waLink), mimeType: "image/png" as const },
    };
  }

  /** The language asked for, else the account's, else the API's default. */
  private static locale(
    asked: LinkLocale | undefined,
    account: unknown,
  ): LinkLocale | undefined {
    if (asked) return asked;
    return LOCALES.find((locale) => locale === account);
  }

  private static alreadyLinked(account: Record<string, unknown>) {
    const last4 = textOrNull(account.phone_last4);
    const number = last4
      ? `The WhatsApp number ending in ${last4}`
      : "A WhatsApp number";
    const gap = accountGap(account);
    const rest = gap
      ? gapWords(gap, account)
      : "There is nothing to do. To move your reminders to a different number, tell me and I will show a new link.";
    return {
      state: "linked",
      phone_last4: last4,
      next_step: `${number} is already linked. ${rest}`,
    };
  }
}
