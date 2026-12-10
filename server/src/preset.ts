import { type McpTool, ToolPreset } from "@calypsohq/elephant-mcp-server/kit";
import { READ } from "./groups.js";
import { CancelReminderTool } from "./tools/CancelReminderTool.js";
import { ConnectTool } from "./tools/ConnectTool.js";
import { CreateReminderTool } from "./tools/CreateReminderTool.js";
import { ListRemindersTool } from "./tools/ListRemindersTool.js";
import type { RemindersContext } from "./tools/RemindersTool.js";
import { SetTimeZoneTool } from "./tools/SetTimeZoneTool.js";
import { StatusTool } from "./tools/StatusTool.js";
import { UpdateReminderTool } from "./tools/UpdateReminderTool.js";

/** Any tool of this server: the two that look, and the five that change the person's own reminders. */
export type RemindersMcpTool = McpTool<RemindersContext>;

/**
 * Said to every caller, word for word.
 *
 * It describes the server and how its tools are used, and nothing else: an
 * assistant directory reads these words when it scans the server, and one
 * connection's copy is what every user of that directory is served. So they
 * do not vary by connection, and they give no orders about the assistant's
 * own wording; those live in the tool descriptions and the plugin's skills.
 */
export const INSTRUCTIONS = [
  "Remind Me on WhatsApp by Calypso sets reminders that arrive on the user's own WhatsApp at the time they asked for, in their own time zone, with Done and Snooze buttons.",
  "It messages only the user: it cannot message anyone else, it does not read WhatsApp chats, and nothing on WhatsApp answers questions. When the user asks for any of those, do not call a tool; say this connection cannot.",
  "Start with reminders-status. It says whether a WhatsApp number is linked and whether the time zone is confirmed, and its next_step says what is missing.",
  "To link a number, call reminders-connect, show the image and the link it returns and say its next_step as written. The user sends one WhatsApp message that is already written for them, so a phone number or a code is never typed into the chat. When they say it is done, call reminders-status again.",
  "Before the first reminder, confirm the time zone with the user by showing the current time there (local_time_now), then save it with reminders-set-time-zone.",
  "Send reminder times as the user's wall-clock time (due_local, YYYY-MM-DDTHH:MM), worked out from local_time_now, never as UTC. After reminders-create, read back when the reminder is due and its `in`.",
  "Use reminders-list to see what is set, reminders-update to change a reminder and reminders-cancel to cancel one, always by the id the list returned.",
].join(" ");

/** Every caller is told the same thing, whatever their connection carries. */
export function composeInstructions(about: string): string {
  return about;
}

/**
 * Remind Me on WhatsApp by Calypso: one endpoint, two scopes, seven tools.
 *
 * The path names the product, as Elephant's and WhatsApp Agent's do,
 * because Calypso's authorization server tells products apart by the path
 * of the resource.
 */
export const REMINDERS = new ToolPreset<RemindersMcpTool>({
  id: "whatsapp-reminders",
  path: "/reminders/mcp",
  serverName: "whatsapp-reminders",
  displayName: "Remind Me on WhatsApp by Calypso",
  scope: READ.scope,
  instructions: INSTRUCTIONS,
  documentationUrl: "https://www.calypso.so/whatsapp-reminders",
  composeInstructions,
  tools: [
    new StatusTool(),
    new ConnectTool(),
    new SetTimeZoneTool(),
    new CreateReminderTool(),
    new ListRemindersTool(),
    new UpdateReminderTool(),
    new CancelReminderTool(),
  ],
});
