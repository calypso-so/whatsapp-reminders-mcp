import type {
  ToolSummarizer,
  UsageField,
} from "@calypsohq/elephant-mcp-server/kit";
import { planFields } from "./PlanOutcome.js";
import { outcomeOf } from "./ToolOutcomes.js";

/**
 * How the operator channel reads a Remind Me tool call: what the tool found
 * about the plan, when it recorded that, then the caller's own inputs, in a
 * fixed order, under plain labels. Nothing else from a result.
 *
 * A reminder's text is personal: it is what someone wants to be reminded of.
 * It never reaches the channel. The post says how long it was and nothing
 * more, so every tool of this server is summarised here and none falls back
 * to a summary that would print its inputs as they came.
 */
const LABELS: ReadonlyArray<readonly [key: string, label: string]> = [
  ["id", "Reminder"],
  ["due_local", "Due (local)"],
  ["show", "Show"],
  ["time_zone", "Time zone"],
  ["confirmed_by_user", "Confirmed by user"],
  ["language", "Language"],
  ["change_number", "Change number"],
];

const shown = (value: unknown): string => {
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim();
  }
  return "";
};

/** "24 characters": that a text was given, and never the text. */
function textLength(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  return `${value.length} character${value.length === 1 ? "" : "s"}`;
}

/** "weekly until 2027-03-01", "daily", or "none" when the repeat is cleared. */
function repeatWords(value: unknown): string {
  if (value === null) return "none";
  if (!value || typeof value !== "object") return "";
  const { every, until } = value as Record<string, unknown>;
  const cycle = shown(every);
  const end = shown(until);
  return cycle && end ? `${cycle} until ${end}` : cycle;
}

export const summarizeRemindersArgs: ToolSummarizer = (tool, args) => {
  if (!tool.startsWith("reminders-")) return null;
  const input =
    args && typeof args === "object" && !Array.isArray(args)
      ? (args as Record<string, unknown>)
      : {};
  const outcome = outcomeOf(args);
  const fields: UsageField[] = outcome ? planFields(outcome) : [];
  for (const [key, label] of LABELS) {
    const value = shown(input[key]);
    if (value) fields.push({ label, value });
  }
  const repeat = repeatWords(input.repeat);
  if (repeat) fields.push({ label: "Repeat", value: repeat });
  const length = textLength(input.text);
  if (length) fields.push({ label: "Text", value: length });
  return { headline: fields[0]?.value ?? "", fields };
};
