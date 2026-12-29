import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import type { FirstRunHost as CardHost } from "../src/firstRun/FirstRunController.js";
import { type DeviceSigns, onAPhone } from "../src/firstRun/FirstRunDevice.js";
import { START_TOOL, WATCH_TOOL } from "../src/firstRun/FirstRunPayload.js";
import { PlanLink } from "./PlanLink.js";

/** How long one call to the server may take before the card counts it as failed. */
const CALL_TIMEOUT_MS = 30_000;

/**
 * The card's way to the host, and through it to this server's two card
 * tools. The only file that knows the host's protocol (MCP Apps), and it
 * leaves the protocol itself to the official client.
 */
export class FirstRunHost implements CardHost {
  private readonly app = new App(
    { name: "Remind Me first reminder card", version: "1" },
    {},
    // The card's height follows its content; the client reports it.
    { autoResize: true },
  );

  /** What the plan faces ask, on this page's own connection. */
  readonly plan = new PlanLink(this.app);

  /** Where the host says it runs, when it says. */
  private platform: string | undefined;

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

  start(args: { time_zone?: string; language: string }): Promise<unknown> {
    return this.app.callServerTool(
      { name: START_TOOL, arguments: args },
      { timeout: CALL_TIMEOUT_MS },
    );
  }

  watch(args: { reminder_id?: string }): Promise<unknown> {
    return this.app.callServerTool(
      { name: WATCH_TOOL, arguments: args },
      { timeout: CALL_TIMEOUT_MS },
    );
  }

  /** True when the host opened the link; false when it would not or could not. */
  openLink(url: string): Promise<boolean> {
    return this.plan.open(url);
  }

  tell(text: string): void {
    // A host that takes no word from a card is simply not told.
    this.app
      .updateModelContext({ content: [{ type: "text", text }] })
      .catch(() => {});
  }

  onAPhone(): boolean {
    return onAPhone(this.device());
  }

  /** The device's own time zone, as its clock is set. */
  zone(): string | undefined {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
      return undefined;
    }
  }

  private device(): DeviceSigns {
    return {
      // The shorter side of the device's screen tells a phone from a computer.
      screen: Math.round(Math.min(window.screen.width, window.screen.height)),
      touch: window.matchMedia("(pointer: coarse)").matches,
      platform: this.platform,
    };
  }

  private look(
    context: ReturnType<App["getHostContext"]> | Record<string, unknown>,
  ): void {
    if (!context) return;
    const { theme, styles, locale, platform } = context as {
      theme?: "light" | "dark";
      styles?: { variables?: Record<string, string> };
      locale?: string;
      platform?: string;
    };
    if (platform) this.platform = platform;
    if (theme) applyDocumentTheme(theme);
    if (styles?.variables) {
      applyHostStyleVariables(
        styles.variables as Parameters<typeof applyHostStyleVariables>[0],
      );
    }
    if (locale) this.onLocale(locale);
  }
}
