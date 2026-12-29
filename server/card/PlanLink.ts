import type { App } from "@modelcontextprotocol/ext-apps";
import {
  type PlanReport,
  USAGE_WATCH_TOOL,
} from "../src/planCard/PlanPayload.js";

/** How long one call to the server may take before the card counts it as failed. */
const CALL_TIMEOUT_MS = 30_000;

/**
 * What the plan faces ask of a host, whichever page draws them: one tool,
 * which only reads, a link to open, and a message to pass on. Each page's
 * host holds one of these on its own connection.
 */
export class PlanLink {
  constructor(private readonly app: App) {}

  /**
   * How the plan stands now. What the card was showing, and a button the
   * person pressed, go with the read: the server's notes for its operators,
   * and nothing the answer depends on.
   */
  watch(report: PlanReport): Promise<unknown> {
    return this.app.callServerTool(
      { name: USAGE_WATCH_TOOL, arguments: report },
      { timeout: CALL_TIMEOUT_MS },
    );
  }

  /** True when the host opened the link; false when it would not or could not. */
  async open(url: string): Promise<boolean> {
    try {
      const { isError } = await this.app.openLink({ url });
      return !isError;
    } catch {
      return false;
    }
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
}
