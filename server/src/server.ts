import {
  ApiKeyStrategy,
  type AuthStrategy,
  BearerAuthenticator,
  type HttpConfig,
  HttpServer,
  JwtGrantStrategy,
  ProtectedResourceMetadata,
  RateLimiter,
  SlackUsageNotices,
  TokenCipher,
} from "@calypsohq/elephant-mcp-server/kit";
import { createRemoteJWKSet } from "jose";
import { FirstRunRollout } from "./firstRun/FirstRunRollout.js";
import { ListCardRollout } from "./listCard/ListCardRollout.js";
import { summarizeRemindersArgs } from "./notices/RemindersUsageSummary.js";
import { PlanCardRollout } from "./planCard/PlanCardRollout.js";
import { REMINDERS } from "./preset.js";
import { RemindersEndpoint } from "./RemindersEndpoint.js";
import type { PackageInfo } from "./RemindersMcpServer.js";

/** The env names this server reads, and where it is served when they do not say. */
export const PRODUCT = {
  prefix: "REMINDERS",
  publicBaseUrl: "https://reminders-mcp.calypso.so",
} as const;

/**
 * Wires the hosted server: who may call (a Calypso project key, or a token
 * Calypso's authorization server issued for this resource), the one endpoint,
 * and the HTTP router. The only place that knows every piece.
 */
export function composeRemindersServer(
  config: HttpConfig,
  packageInfo: PackageInfo,
): HttpServer {
  const metadata = new ProtectedResourceMetadata(
    config.publicBaseUrl,
    config.issuer,
  );
  const strategies: AuthStrategy[] = [new ApiKeyStrategy()];
  if (config.tokenEncKey) {
    strategies.push(
      new JwtGrantStrategy({
        issuer: config.issuer,
        keys: createRemoteJWKSet(new URL(config.jwksUrl)),
        cipher: new TokenCipher(config.tokenEncKey),
        publicBaseUrl: config.publicBaseUrl,
        resourceMetadataUrl: (resource) => metadata.urlFor(resource) ?? "",
      }),
    );
  }
  const authenticator = new BearerAuthenticator(strategies, (resource) =>
    config.oauthEnabled ? metadata.urlFor(resource) : undefined,
  );
  // REMINDERS_SLACK_WEBHOOK_URL: one channel hears every tool call, and
  // never a reminder's text. Without it nobody is told.
  const notices = config.slackWebhookUrl
    ? new SlackUsageNotices(
        config.slackWebhookUrl,
        {
          version: packageInfo.version,
          publicBaseUrl: config.publicBaseUrl,
          product: { label: "Remind Me", emoji: "⏰" },
        },
        { summarize: summarizeRemindersArgs },
      )
    : undefined;
  const firstRun = FirstRunRollout.fromEnv();
  const listCard = ListCardRollout.fromEnv();
  const planCards = PlanCardRollout.fromEnv();
  return new HttpServer({
    endpoints: [
      new RemindersEndpoint({
        preset: REMINDERS,
        authenticator,
        limiter: new RateLimiter(config.requestsPerMinute),
        apiBaseUrl: config.apiBaseUrl,
        packageInfo,
        notices,
        // REMINDERS_NEW_PROTOCOL=on also answers the 2026-07-28 protocol.
        newProtocol: config.newProtocol,
        // REMINDERS_FIRST_RUN=on puts the reminder first: a new person's is
        // kept, and a card walks them through the one step left.
        firstRun,
        // REMINDERS_LIST_CARD=on brings a card beside reminders-list that
        // lays the reminders out by day.
        listCard,
        // REMINDERS_PLAN_CARDS=on shows how the month's reminders and the
        // plan stand, on the cards and in two tools of their own.
        planCards,
      }),
    ],
    metadata,
    maxBodyBytes: config.maxBodyBytes,
    version: packageInfo.version,
    // Served as plain text at /.well-known/openai-apps-challenge when set.
    openaiChallengeToken: config.openaiChallengeToken,
    log: (line) => console.log(JSON.stringify(line)),
  });
}
