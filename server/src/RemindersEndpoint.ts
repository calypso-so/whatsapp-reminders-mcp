import {
  type BearerAuthenticator,
  type Credential,
  type McpServer,
  type RateLimiter,
  StatelessMcpEndpoint,
  type ToolPreset,
  type UsageNotices,
} from "@calypsohq/elephant-mcp-server/kit";
import type { FirstRunRollout } from "./firstRun/FirstRunRollout.js";
import type { ListCardRollout } from "./listCard/ListCardRollout.js";
import type { PlanCardRollout } from "./planCard/PlanCardRollout.js";
import type { RemindersMcpTool } from "./preset.js";
import {
  createRemindersMcpServer,
  type PackageInfo,
} from "./RemindersMcpServer.js";

export type RemindersEndpointOptions = {
  readonly preset: ToolPreset<RemindersMcpTool>;
  readonly authenticator: BearerAuthenticator;
  readonly limiter: RateLimiter;
  readonly apiBaseUrl: string;
  readonly packageInfo: PackageInfo;
  /** Told after each tool call; absent, nobody is told. */
  readonly notices?: UsageNotices;
  /** Also answer the 2026-07-28 protocol; off unless said. */
  readonly newProtocol?: boolean;
  /** Whether the reminder comes first. Absent, it does not. */
  readonly firstRun?: FirstRunRollout;
  /** Whether the list comes with a card. Absent, it does not. */
  readonly listCard?: ListCardRollout;
  /** Whether the cards show how the plan stands. Absent, they do not. */
  readonly planCards?: PlanCardRollout;
};

/**
 * Remind Me on WhatsApp served over stateless Streamable HTTP.
 *
 * Authentication, the request budget and the transport are the kit's. This
 * class adds the one step that is ours: a server bound to the caller's key,
 * which is what tells the API whose reminders these are.
 */
export class RemindersEndpoint extends StatelessMcpEndpoint<
  ToolPreset<RemindersMcpTool>
> {
  constructor(private readonly options: RemindersEndpointOptions) {
    super(options);
  }

  protected async serverFor(credential: Credential): Promise<McpServer> {
    return createRemindersMcpServer({
      preset: this.preset,
      api: { apiKey: credential.apiKey, apiBaseUrl: this.options.apiBaseUrl },
      packageInfo: this.options.packageInfo,
      principal: credential.principal,
      scopes: credential.scopes,
      grant: credential.grant,
      notices: this.options.notices,
      firstRun: this.options.firstRun,
      listCard: this.options.listCard,
      planCards: this.options.planCards,
    });
  }
}
