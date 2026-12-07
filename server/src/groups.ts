import { ToolGroup } from "@calypsohq/elephant-mcp-server/kit";

/** OAuth scope for seeing the set-up and the reminders. */
export const REMINDERS_READ_SCOPE = "reminders:read";

/** OAuth scope for linking a number, the time zone, and the reminders themselves. */
export const REMINDERS_WRITE_SCOPE = "reminders:write";

/**
 * Looking: whether reminders are set up, and which reminders exist. Nothing
 * in this group changes anything.
 */
export const READ = ToolGroup.define({
  id: "read",
  scope: REMINDERS_READ_SCOPE,
  can: "see whether reminders are set up and list the user's reminders",
  cannot: "",
});

/**
 * Everything that changes something, all of it the person's own: the
 * WhatsApp number reminders go to, their time zone, and their reminders.
 * Consent asks for both scopes together, so every connection holds both.
 */
export const WRITE = ToolGroup.define({
  id: "write",
  scope: REMINDERS_WRITE_SCOPE,
  can: "link the user's own WhatsApp number, confirm their time zone, and create, change and cancel their reminders",
  cannot: "create, change or cancel reminders",
});
