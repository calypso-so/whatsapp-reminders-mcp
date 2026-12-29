import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpCard } from "@calypsohq/elephant-mcp-server/kit";

/** Where a person's reminders live on the web: the card's own origin. */
export const REMINDERS_ORIGIN = "https://reminders.calypso.so";

/**
 * The first-run card: the page a host draws beside a reminder that is kept
 * until the person's number is known.
 *
 * It shows the reminder and one button. The press confirms the time zone on
 * show and writes the WhatsApp message; after that the card watches by
 * itself until the message arrived and the yes was tapped. It calls two
 * tools the model is never offered, and reaches nothing else, so its list of
 * origins stays empty.
 *
 * The page is built into `dist/firstRun/first-run.html`
 * (`scripts/build-card.mjs`). Its address carries a fingerprint of the page:
 * a host keeps a card by its address, so a changed page gets a new one.
 */

/**
 * The fingerprints of the pages published before this one. An address that
 * was ever published keeps answering, with the page of today: when the page
 * changes, the fingerprint it had goes on this list.
 */
const EARLIER_FINGERPRINTS: readonly string[] = [
  // 0.5.0: the first reminder alone, before the page also drew the plan.
  "8c6744db631e",
];

const address = (fingerprint: string) =>
  `ui://reminders/first-run-${fingerprint}.html`;

export class FirstRunCard extends McpCard {
  readonly name = "Remind Me first reminder card";
  readonly description =
    "Shows the reminder that is kept for a new user and the one step left: sending a WhatsApp message that is already written, so the number is known.";
  readonly uri: string;
  readonly domain = REMINDERS_ORIGIN;
  /** The card draws its own outline, so the host is asked to add none. */
  override readonly prefersBorder = false;

  constructor(private readonly page: string = FirstRunCard.builtPage()) {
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
    return readFileSync(path.join(here, "first-run.html"), "utf8");
  }
}

/** Today's page, answering at an address a host may still hold. */
class EarlierAddress extends McpCard {
  readonly name: string;
  readonly description: string;
  readonly domain: string;

  constructor(
    private readonly card: FirstRunCard,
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
