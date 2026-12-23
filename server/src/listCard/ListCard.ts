import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpCard } from "@calypsohq/elephant-mcp-server/kit";
import { REMINDERS_ORIGIN } from "../firstRun/FirstRunCard.js";

/**
 * The list card: the page a host draws beside `reminders-list`.
 *
 * It lays the reminders out like a day planner: the next one on top with how
 * long until it arrives, the rest under their days. A row's Change and
 * Cancel ask the assistant in the person's own words; the card itself calls
 * no tool and reaches nothing, so its list of origins stays empty.
 *
 * The page is built into `dist/listCard/list.html`
 * (`scripts/build-card.mjs`). Its address carries a fingerprint of the page:
 * a host keeps a card by its address, so a changed page gets a new one.
 */

/** The fingerprints of the pages published before this one (see `FirstRunCard`). */
const EARLIER_FINGERPRINTS: readonly string[] = [];

const address = (fingerprint: string) =>
  `ui://reminders/list-${fingerprint}.html`;

export class ListCard extends McpCard {
  readonly name = "Remind Me reminders list";
  readonly description =
    "Shows the user's reminders by day, with the next one on top and how long until it arrives.";
  readonly uri: string;
  readonly domain = REMINDERS_ORIGIN;
  /** The card draws its own outline, so the host is asked to add none. */
  override readonly prefersBorder = false;

  constructor(private readonly page: string = ListCard.builtPage()) {
    super();
    const fingerprint = createHash("sha256").update(page).digest("hex");
    this.uri = address(fingerprint.slice(0, 12));
  }

  /** This page under each address an earlier page was published under. */
  earlier(): readonly McpCard[] {
    return EARLIER_FINGERPRINTS.map(address)
      .filter((uri) => uri !== this.uri)
      .map((uri) => new EarlierAddress(this, uri));
  }

  html(): string {
    return this.page;
  }

  /** The page as the build left it, beside this file. */
  static builtPage(): string {
    const here = path.dirname(fileURLToPath(import.meta.url));
    return readFileSync(path.join(here, "list.html"), "utf8");
  }
}

/** Today's page, answering at an address a host may still hold. */
class EarlierAddress extends McpCard {
  readonly name: string;
  readonly description: string;
  readonly domain: string;

  constructor(
    private readonly card: ListCard,
    readonly uri: string,
  ) {
    super();
    this.name = `${card.name}, at ${uri}`;
    this.description = card.description;
    this.domain = card.domain;
  }

  html(): string {
    return this.card.html();
  }

  override meta() {
    return this.card.meta();
  }
}
