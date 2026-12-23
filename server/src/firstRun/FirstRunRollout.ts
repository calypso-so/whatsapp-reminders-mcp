import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import type { RemindersMcpTool } from "../preset.js";
import { ConnectTool } from "../tools/ConnectTool.js";
import { CreateReminderTool } from "../tools/CreateReminderTool.js";
import { FirstRunStartTool } from "../tools/FirstRunStartTool.js";
import { FirstRunWatchTool } from "../tools/FirstRunWatchTool.js";
import { StatusTool } from "../tools/StatusTool.js";
import { FIRST_RUN_CARD_HOSTS_ENV, FirstRun } from "./FirstRun.js";
import { FirstRunCard } from "./FirstRunCard.js";
import { FIRST_RUN_INSTRUCTIONS } from "./FirstRunWords.js";

/** The env name of the switch: `on` puts the reminder first. */
export const FIRST_RUN_ENV = "REMINDERS_FIRST_RUN";

const ON: ReadonlySet<string> = new Set(["1", "true", "on", "yes"]);

/**
 * Whether the reminder comes first.
 *
 * Off or unset, every caller is offered exactly the tools, the wording and
 * the instructions of the release before it. On, three tools are swapped for
 * the ones that keep a new person's reminder and bring the card, and the
 * card's own two tools are added. A caller who may not set reminders is
 * offered none of it.
 *
 * It needs the API's own switch (`REMINDERS_FIRST_RUN` in AIcore) to keep
 * anything: without it the API refuses as before and the tools say so.
 */
export class FirstRunRollout {
  private readonly swapped: ReadonlyMap<string, RemindersMcpTool>;
  private readonly own: readonly RemindersMcpTool[];
  private readonly earlier: readonly McpCard[];

  private constructor(card: McpCard | undefined, hosts: string | undefined) {
    if (!card) {
      this.swapped = new Map();
      this.own = [];
      this.earlier = [];
      return;
    }
    const firstRun = new FirstRun(card, hosts);
    const create = new CreateReminderTool(firstRun);
    this.swapped = new Map<string, RemindersMcpTool>(
      [new StatusTool(firstRun), new ConnectTool(firstRun), create].map(
        (tool) => [tool.name, tool],
      ),
    );
    this.own = [new FirstRunStartTool(card), new FirstRunWatchTool(card)];
    this.earlier = card instanceof FirstRunCard ? card.earlier() : [];
  }

  static off(): FirstRunRollout {
    return new FirstRunRollout(undefined, undefined);
  }

  /** Built once, at start: a server without its card page stops there, not on a person's call. */
  static fromEnv(
    env: NodeJS.ProcessEnv = process.env,
    card: () => McpCard = () => new FirstRunCard(),
  ): FirstRunRollout {
    const on = ON.has((env[FIRST_RUN_ENV] ?? "").trim().toLowerCase());
    return new FirstRunRollout(
      on ? card() : undefined,
      env[FIRST_RUN_CARD_HOSTS_ENV],
    );
  }

  get on(): boolean {
    return this.own.length > 0;
  }

  /** The instructions this caller is served. */
  instructions(usual: string): string {
    return this.on ? FIRST_RUN_INSTRUCTIONS : usual;
  }

  /** The tools this caller is offered, given the ones the preset offers them. */
  toolsFor(offered: readonly RemindersMcpTool[]): readonly RemindersMcpTool[] {
    const create = this.swapped.get("reminders-create");
    // Someone who may only look keeps the plain tools: a card whose button
    // could set nothing is no help.
    if (!create || !offered.some((tool) => tool.name === create.name)) {
      return offered;
    }
    return offered.flatMap<RemindersMcpTool>((tool) =>
      tool.name === create.name
        ? [create, ...this.own]
        : [this.swapped.get(tool.name) ?? tool],
    );
  }

  /** The card under the addresses it had before, for a caller who is offered it. */
  earlierCards(tools: readonly RemindersMcpTool[]): readonly McpCard[] {
    return this.own.some((tool) => tools.includes(tool)) ? this.earlier : [];
  }
}
