import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import { ListCard } from "../listCard/ListCard.js";
import {
  LIST_CARD_HOSTS_ENV,
  ListCardOffer,
  switchedOn,
} from "../listCard/ListCardRollout.js";
import type { RemindersMcpTool } from "../preset.js";
import { UsageTool } from "../tools/UsageTool.js";
import { UsageWatchTool } from "../tools/UsageWatchTool.js";

/** The env name of the switch: `on` brings the plan cards. */
export const PLAN_CARDS_ENV = "REMINDERS_PLAN_CARDS";

/** The tool the plan's two follow in the list a caller is offered. */
const AFTER = "reminders-list";

/**
 * Whether the cards show how the month's reminders and the plan stand.
 *
 * Off or unset, every caller is offered exactly the tools and the answers
 * of the release before it, and nothing of the plan is said. On, two tools
 * are added: the one a person's question about their plan is answered by,
 * and the card's own look; and the answers that speak of the month (the
 * list, and a reminder asked for with none left) also carry the plan.
 *
 * The plan faces are drawn on the pages the cards already have, so the two
 * tools bring the list card's page and lean on it for the apps already seen
 * drawing that page (`REMINDERS_LIST_CARD_HOSTS`). They read what the
 * list's reader may already read, so they need no scope of their own.
 */
export class PlanCardRollout {
  private readonly own: readonly RemindersMcpTool[];
  private readonly earlier: readonly McpCard[];

  private constructor(card: McpCard | undefined, hosts: string | undefined) {
    if (!card) {
      this.own = [];
      this.earlier = [];
      return;
    }
    const offer = new ListCardOffer(card, hosts);
    this.own = [new UsageTool(offer), new UsageWatchTool(card)];
    this.earlier = card instanceof ListCard ? card.earlier() : [];
  }

  static off(): PlanCardRollout {
    return new PlanCardRollout(undefined, undefined);
  }

  /** Built once, at start: a server without its card page stops there, not on a person's call. */
  static fromEnv(
    env: NodeJS.ProcessEnv = process.env,
    card: () => McpCard = () => new ListCard(),
  ): PlanCardRollout {
    return new PlanCardRollout(
      switchedOn(env[PLAN_CARDS_ENV]) ? card() : undefined,
      env[LIST_CARD_HOSTS_ENV],
    );
  }

  get on(): boolean {
    return this.own.length > 0;
  }

  /** The tools this caller is offered, given the ones offered so far. */
  toolsFor(offered: readonly RemindersMcpTool[]): readonly RemindersMcpTool[] {
    if (!this.on) return offered;
    return offered.flatMap<RemindersMcpTool>((tool) =>
      tool.name === AFTER ? [tool, ...this.own] : [tool],
    );
  }

  /** The page under the addresses it had before, for a caller who is offered the plan's tools. */
  earlierCards(tools: readonly RemindersMcpTool[]): readonly McpCard[] {
    return this.own.some((tool) => tools.includes(tool)) ? this.earlier : [];
  }
}
