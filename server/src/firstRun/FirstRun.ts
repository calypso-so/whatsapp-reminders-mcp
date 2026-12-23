import type { McpCard } from "@calypsohq/elephant-mcp-server/kit";

/** The env name that lists the apps told to lean on the first-run card. */
export const FIRST_RUN_CARD_HOSTS_ENV = "REMINDERS_FIRST_RUN_CARD_HOSTS";

/**
 * What a tool is handed while the first run is on: the card it brings, and
 * whether the caller's app is one that draws it.
 *
 * The endpoint keeps nothing between requests, so a call does not know what
 * its app can draw. What it knows is the name the app registered with. An
 * app is named in the env, comma separated, only after it has been seen
 * drawing the card: its own copy of the tool list may be a day old, and
 * words that say "it is on the card" would then point at nothing. Unset, no
 * app is told to look at a card, and every caller gets words that need none.
 */
export class FirstRun {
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
