import {
  type CalypsoApiConfig,
  CardRegistrar,
  type GrantFacts,
  GrantScopes,
  McpServer,
  ToolLogger,
  type ToolPreset,
  ToolRegistrar,
  type UsageNotices,
} from "@calypsohq/elephant-mcp-server/kit";
import { RemindersApi } from "./api/RemindersApi.js";
import type { FirstRunRollout } from "./firstRun/FirstRunRollout.js";
import type { ListCardRollout } from "./listCard/ListCardRollout.js";
import { planNews } from "./notices/PlanOutcome.js";
import { outcomeOf, ToolOutcomes } from "./notices/ToolOutcomes.js";
import type { PlanCardRollout } from "./planCard/PlanCardRollout.js";
import type { RemindersMcpTool } from "./preset.js";
import { registerPrompts } from "./prompts.js";
import type { RemindersContext } from "./tools/RemindersTool.js";

export type PackageInfo = { readonly name: string; readonly version: string };

export type RemindersMcpServerOptions = {
  readonly preset: ToolPreset<RemindersMcpTool>;
  /** The caller's Calypso API key and the API base URL. */
  readonly api: CalypsoApiConfig;
  readonly packageInfo: PackageInfo;
  /** Safe-to-log label for the caller, e.g. `grant:<id>`. */
  readonly principal: string;
  /** The OAuth scopes the caller's grant carries; absent for a raw API key. */
  readonly scopes?: readonly string[];
  /** The grant's non-secret facts, for the operator notices. */
  readonly grant?: GrantFacts;
  /** Told after each tool call. Absent (tests), nobody is told. */
  readonly notices?: UsageNotices;
  /** Whether the reminder comes first. Absent, it does not. */
  readonly firstRun?: FirstRunRollout;
  /** Whether the list comes with a card. Absent, it does not. */
  readonly listCard?: ListCardRollout;
  /** Whether the cards show how the plan stands. Absent, they do not. */
  readonly planCards?: PlanCardRollout;
};

/**
 * Builds the MCP server for one caller.
 *
 * Built per request and thrown away after it: the tools close over this
 * caller's API key only, so one person's reminders can never reach another.
 */
export function createRemindersMcpServer(
  options: RemindersMcpServerOptions,
): McpServer {
  const { preset, packageInfo } = options;
  const grant = GrantScopes.of(options.scopes);
  const server = new McpServer(
    {
      name: preset.serverName,
      title: preset.displayName,
      version: packageInfo.version,
    },
    {
      capabilities: { logging: {} },
      instructions:
        options.firstRun?.instructions(preset.instructionsFor(grant)) ??
        preset.instructionsFor(grant),
    },
  );
  const outcomes = new ToolOutcomes();
  const context: RemindersContext = {
    log: new ToolLogger(server, options.principal),
    api: new RemindersApi(options.api),
    outcomes,
    ...(options.grant?.clientName
      ? { clientName: options.grant.clientName }
      : {}),
    ...(options.planCards?.on ? { planCards: true } : {}),
  };
  const { notices } = options;
  const offered = preset.toolsFor(grant);
  const withFirstRun = options.firstRun?.toolsFor(offered) ?? offered;
  const withList = options.listCard?.toolsFor(withFirstRun) ?? withFirstRun;
  const tools = options.planCards?.toolsFor(withList) ?? withList;
  for (const tool of tools) {
    // Every call is reported once it has its result, with who made it.
    ToolRegistrar.register(
      server,
      tool,
      context,
      notices &&
        ((report) => {
          // What a tool found about the plan travels beside the caller's inputs.
          const args = outcomes.attach(report.args);
          // A card on hold looks every few seconds. A look that found
          // nothing new is not posted; room found again is, and a failed one.
          if (report.outcome === "ok" && !planNews(outcomeOf(args))) return;
          notices.toolCalled({
            ...report,
            args,
            principal: options.principal,
            scopes: options.scopes ?? [],
            grant: options.grant,
          });
        }),
    );
  }
  for (const card of [
    ...(options.firstRun?.earlierCards(tools) ?? []),
    ...(options.listCard?.earlierCards(tools) ?? []),
    ...(options.planCards?.earlierCards(tools) ?? []),
  ]) {
    CardRegistrar.ensure(server, card);
  }
  registerPrompts(server);
  return server;
}
