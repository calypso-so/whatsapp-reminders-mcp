import type { McpCard, ToolArgs } from "@calypsohq/elephant-mcp-server/kit";
import { z } from "zod";
import { accountGap, confirmButton, gapWords } from "../accountStep.js";
import type { LinkLocale, RemindersApi } from "../api/RemindersApi.js";
import type { FirstRun } from "../firstRun/FirstRun.js";
import { firstRunPayload, forCard } from "../firstRun/FirstRunFacts.js";
import { messageToSend } from "../firstRun/FirstRunWords.js";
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

/** The message to send, as the API wrote it for this call. */
export type IssuedLink = {
  readonly waLink: string;
  readonly seconds: number;
  /** `messaged`: the message already arrived and the yes is left. */
  readonly moment: "issued" | "messaged";
  readonly locale: LinkLocale | undefined;
};

/**
 * Asks the API for the message to send, in the language asked for, else the
 * account's, else the API's default.
 */
export async function issueLink(
  api: RemindersApi,
  asked: LinkLocale | undefined,
  accountLocale: unknown,
): Promise<IssuedLink> {
  const locale = asked ?? LOCALES.find((known) => known === accountLocale);
  const link = fieldsOf(await api.link(locale));
  const waLink = textOrNull(link.wa_link);
  if (!waLink?.startsWith("https://wa.me/")) {
    throw new Error("The answer carried no WhatsApp link.");
  }
  const seconds =
    typeof link.valid_for_seconds === "number" && link.valid_for_seconds > 0
      ? Math.floor(link.valid_for_seconds)
      : 0;
  if (seconds === 0) throw new Error("The link has already run out.");
  return {
    waLink,
    seconds,
    moment: link.state === "messaged" ? "messaged" : "issued",
    locale,
  };
}

const TITLE = "Connect WhatsApp";
const DESCRIPTION = [
  "Links the user's own WhatsApp number, so reminders have somewhere to arrive. Returns a QR code as an image and `wa_link`, the same link as text: both open WhatsApp with a message already written to the reminders number. The user presses send, then taps the button in the reply that turns reminders on. `valid_for_seconds` is how long the link works, and `next_step` is the words to say.",
  "",
  "Use it when reminders-status says no number is linked, or when the user asks to connect WhatsApp. Show the image and the link, and say `next_step` as written. Never ask the user for a phone number or a code, and never ask them to type the message themselves: the link carries it.",
  "When the user says they are done, call reminders-status, not this tool. Called again while a link is live, it returns the same link with the seconds left.",
  "When a number is already linked it says so and returns no link, unless `change_number` is true because the user asked to move their reminders to another number.",
].join("\n");

/** The same tool, worded for what the step is: one message, so the number is known. */
const FIRST_RUN_TITLE = "Confirm your WhatsApp number";
const FIRST_RUN_DESCRIPTION = [
  "Shows the one WhatsApp message the user sends so reminders know which number is theirs. Returns `wa_link`, which opens WhatsApp with the message already written to the reminders number, and the same link as a picture for a phone's camera. The user presses send, then taps the yes button in the reply. It does not connect to or read their WhatsApp. `valid_for_seconds` is how long the message can be sent, and `next_step` is the words to say.",
  "",
  "Use it when the user asks to get reminders on their WhatsApp without setting one, or to move them to a different number (`change_number`). A new user does not need it first: reminders-create keeps their reminder and returns this same step. Never ask the user for a phone number, and never ask them to type the message themselves.",
  "With `on_card: true` a card beside the result holds the step and updates by itself. Otherwise show the picture and the link, and when the user says they are done, call reminders-status.",
  "When a number is already known it says so and returns no link, unless `change_number` is true.",
].join("\n");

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
  readonly title: string;
  readonly description: string;
  override readonly card?: McpCard;

  /** `firstRun`: the reminder comes first, and this step is worded as what it is. */
  constructor(private readonly firstRun?: FirstRun) {
    super();
    this.title = firstRun ? FIRST_RUN_TITLE : TITLE;
    this.description = firstRun ? FIRST_RUN_DESCRIPTION : DESCRIPTION;
    this.card = firstRun?.card;
  }

  readonly inputSchema = inputSchema;
  readonly group = WRITE;
  readonly annotations = CHANGES_IDEMPOTENT;
  protected readonly failure = "Could not make the WhatsApp link.";

  protected async run(
    args: ToolArgs<typeof inputSchema>,
    context: RemindersContext,
  ) {
    const raw = await context.api.account();
    const account = accountView(raw);
    const { firstRun } = this;
    // Where a card is drawn, it holds the step; the words point at it.
    const onCard = firstRun?.drawnBy(context.clientName) ?? false;
    const shown = firstRun ? { on_card: onCard } : {};
    if (accountGap(account) === "reminders_disabled") {
      return {
        json: {
          state: "unavailable",
          next_step: gapWords("reminders_disabled"),
        },
      };
    }
    if (account.linked && args.change_number !== true) {
      return {
        json: {
          ...(firstRun
            ? ConnectTool.alreadyKnown(account)
            : ConnectTool.alreadyLinked(account)),
          ...shown,
        },
        ...(firstRun ? { forCard: forCard(await firstRunPayload(raw)) } : {}),
      };
    }

    const { waLink, seconds, moment, locale } = await issueLink(
      context.api,
      args.language,
      account.locale,
    );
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
        ...shown,
        next_step: firstRun
          ? messageToSend(
              moment,
              validFor(seconds),
              locale ?? account.locale,
              onCard,
            )
          : linkWords(moment, seconds, confirmButton(locale)),
      },
      // A card draws the picture itself.
      ...(onCard
        ? {}
        : {
            image: {
              data: await linkQr(waLink),
              mimeType: "image/png" as const,
            },
          }),
      ...(firstRun
        ? {
            forCard: forCard(
              await firstRunPayload(raw, {
                step: moment === "messaged" ? "one_tap" : "waiting",
                url: waLink,
                secondsLeft: seconds,
              }),
            ),
          }
        : {}),
    };
  }

  /** The same answer where the reminder comes first: worded as what it is. */
  private static alreadyKnown(account: Record<string, unknown>) {
    const last4 = textOrNull(account.phone_last4);
    const where = last4
      ? `the WhatsApp number ending in ${last4}`
      : "your WhatsApp number";
    const gap = accountGap(account);
    const rest = gap
      ? gapWords(gap, account)
      : "There is nothing to do. To move them to a different number, tell me and I will show the message to send from it.";
    return {
      state: "linked",
      phone_last4: last4,
      next_step: `Your reminders already go to ${where}. ${rest}`,
    };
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
