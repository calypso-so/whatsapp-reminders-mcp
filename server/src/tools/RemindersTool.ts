import {
  type InputShape,
  McpTool,
  type ToolLogger,
} from "@calypsohq/elephant-mcp-server/kit";
import type { RemindersApi } from "../api/RemindersApi.js";
import type { ToolOutcomes } from "../notices/ToolOutcomes.js";
import { refusalFor } from "../refusals.js";

/** What every tool is handed for one request: a logger, and the caller's reminders API. */
export type RemindersContext = {
  readonly log: ToolLogger;
  readonly api: RemindersApi;
  /** The name the caller's app registered with, when it signed in with one. */
  readonly clientName?: string;
  /** Where a tool notes what it found, for the operator channel. */
  readonly outcomes?: ToolOutcomes;
  /**
   * The plan cards are on: answers that speak of the month's reminders also
   * carry how the plan stands. Absent, every answer is the one before them.
   */
  readonly planCards?: true;
};

/** The hints of a tool that only looks. */
export const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const;

/**
 * The hints of a tool that changes something of the person's own and can be
 * called twice with the same result. None of them reaches beyond the
 * caller: a reminder goes to their own number and nowhere else.
 */
export const CHANGES_IDEMPOTENT = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

/**
 * The hints of a tool that replaces something the person had set: the old
 * time zone, or a reminder's old text, time or repeat, is gone once it
 * answers. Marked destructive so a client asks before it runs; calling it
 * twice with the same input still ends in the same place.
 */
export const OVERWRITES_IDEMPOTENT = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

/**
 * One Remind Me tool.
 *
 * A subclass names itself, words its inputs, says which group and hints it
 * carries and which API route answers it. What is said once, here, is how a
 * refusal reads: the API refuses with a code, and the model is handed a
 * plain sentence for it instead of the code.
 */
export abstract class RemindersTool<
  Shape extends InputShape = InputShape,
> extends McpTool<RemindersContext, Shape> {
  protected override failureText(error: unknown): string | null {
    const sentence = refusalFor(error);
    return sentence ? `${this.failure} ${sentence}` : null;
  }
}

/** An API answer as a record of fields to read one by one; anything else reads as empty. */
export function fieldsOf(answer: unknown): Record<string, unknown> {
  return (answer && typeof answer === "object" ? answer : {}) as Record<
    string,
    unknown
  >;
}

/** A non-empty string, or null. */
export function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}
