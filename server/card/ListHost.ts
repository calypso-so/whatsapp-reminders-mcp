import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { PlanLink } from "./PlanLink.js";

/**
 * The list card's way to the host. The only file of that card that knows
 * the host's protocol (MCP Apps), and it leaves the protocol itself to the
 * official client. All the list asks of a host is the result it was drawn
 * for, the theme, the language, and to pass on a message the person
 * pressed; the plan faces on the same page ask a little more (`plan`).
 */
export class ListHost {
  private readonly app = new App(
    { name: "Remind Me reminders list", version: "1" },
    {},
    // The card's height follows its content; the client reports it.
    { autoResize: true },
  );

  /** What the plan faces ask, on this page's own connection. */
  readonly plan = new PlanLink(this.app);

  /** The result the host hands the card: now, or one it kept. */
  onDelivered: (result: unknown) => void = () => {};
  /** The host's language changed, or was learned. */
  onLocale: (locale: string | undefined) => void = () => {};

  async open(): Promise<void> {
    // Set before connecting: a host may deliver the result at once.
    this.app.ontoolresult = (result) => this.onDelivered(result);
    this.app.onhostcontextchanged = (context) => this.look(context);
    await this.app.connect();
    this.look(this.app.getHostContext());
  }

  /** Sent as the person's own next message, and only on their press. */
  say(text: string): Promise<void> {
    return this.plan.say(text);
  }

  /** The device's own time zone, as its clock is set. */
  zone(): string | undefined {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
      return undefined;
    }
  }

  private look(
    context: ReturnType<App["getHostContext"]> | Record<string, unknown>,
  ): void {
    if (!context) return;
    const { theme, styles, locale } = context as {
      theme?: "light" | "dark";
      styles?: { variables?: Record<string, string> };
      locale?: string;
    };
    if (theme) applyDocumentTheme(theme);
    if (styles?.variables) {
      applyHostStyleVariables(
        styles.variables as Parameters<typeof applyHostStyleVariables>[0],
      );
    }
    if (locale) this.onLocale(locale);
  }
}
