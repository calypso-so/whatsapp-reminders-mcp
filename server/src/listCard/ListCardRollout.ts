import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import type { RemindersMcpTool } from "../preset.js";
import { ListRemindersTool } from "../tools/ListRemindersTool.js";
import { ListCard } from "./ListCard.js";

/** The env name of the switch: `on` brings the list card. */
export const LIST_CARD_ENV = "REMINDERS_LIST_CARD";
/** The env name that lists the apps told to lean on the list card. */
export const LIST_CARD_HOSTS_ENV = "REMINDERS_LIST_CARD_HOSTS";

const ON: ReadonlySet<string> = new Set(["1", "true", "on", "yes"]);

/** Whether a switch's value in the env turns it on. */
export function switchedOn(value: string | undefined): boolean {
  return ON.has((value ?? "").trim().toLowerCase());
}

/**
 * What `reminders-list` is handed while its card is on: the card, and
 * whether the caller's app is one that draws it.
 *
 * An app is named in the env, comma separated, only after it has been seen
 * drawing the card: its own copy of the tool list may be a day old, and an
 * answer cut short for a card that is not there would leave the person with
 * no list at all. Unset, every caller gets the full list in words.
 */
export class ListCardOffer {
  private readonly hosts: ReadonlySet<string>;

  constructor(
    readonly card: McpCard,
    hosts: string | undefined,
  ) {
    this.hosts = new Set(
      (hosts ?? "")
        .split(",")
        .map((host) => host.trim().toLowerCase())
        .filter(Boolean),
    );
  }

  drawnBy(clientName: string | undefined): boolean {
    return this.hosts.has((clientName ?? "").trim().toLowerCase());
  }
}

/**
 * Whether the list comes with a card.
 *
 * Off or unset, `reminders-list` is the tool of the release before it. On,
 * it is swapped for the one that brings the card; nothing else changes and
 * no tool is added, because the card calls none.
 */
export class ListCardRollout {
  private readonly list?: ListRemindersTool;
  private readonly earlier: readonly McpCard[];

  private constructor(card: McpCard | undefined, hosts: string | undefined) {
    this.list = card
      ? new ListRemindersTool(new ListCardOffer(card, hosts))
      : undefined;
    this.earlier = card instanceof ListCard ? card.earlier() : [];
  }

  static off(): ListCardRollout {
    return new ListCardRollout(undefined, undefined);
  }

  /** Built once, at start: a server without its card page stops there, not on a person's call. */
  static fromEnv(
    env: NodeJS.ProcessEnv = process.env,
    card: () => McpCard = () => new ListCard(),
  ): ListCardRollout {
    return new ListCardRollout(
      switchedOn(env[LIST_CARD_ENV]) ? card() : undefined,
      env[LIST_CARD_HOSTS_ENV],
    );
  }

  get on(): boolean {
    return this.list !== undefined;
  }

  /** The tools this caller is offered, given the ones offered so far. */
  toolsFor(offered: readonly RemindersMcpTool[]): readonly RemindersMcpTool[] {
    const { list } = this;
    if (!list) return offered;
    return offered.map((tool) => (tool.name === list.name ? list : tool));
  }

  /** The card under the addresses it had before, for a caller who is offered it. */
  earlierCards(tools: readonly RemindersMcpTool[]): readonly McpCard[] {
    return this.list && tools.includes(this.list) ? this.earlier : [];
  }
}
