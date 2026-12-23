import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";

/**
 * The list card's way to the host. The only file of that card that knows
 * the host's protocol (MCP Apps), and it leaves the protocol itself to the
 * official client. The card calls no tool: all it asks of a host is the
 * result it was drawn for, the theme, the language, and to pass on a
 * message the person pressed.
 */
export class ListHost {
  private readonly app = new App(
    { name: "Remind Me reminders list", version: "1" },
    {},
    // The card's height follows its content; the client reports it.
    { autoResize: true },
  );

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
  async say(text: string): Promise<void> {
    try {
      await this.app.sendMessage({
        role: "user",
        content: [{ type: "text", text }],
      });
    } catch {
      // A host that takes no messages from a card leaves the button without effect.
    }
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
