import { z } from "zod";

/** The inputs several tools share, worded once. */

export const id = z
  .string()
  .min(1)
  .max(128)
  .describe(
    "The reminder's id: the `id` value reminders-list or reminders-create returned. Never a guess, and never the reminder's text.",
  );

export const text = z
  .string()
  .min(1)
  .max(1000)
  .describe(
    "What to be reminded of, in the user's own words and language, for example `Call Ana about the quote`. One line, up to 300 characters. It is sent to the user's WhatsApp as written.",
  );

export const dueLocal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Use YYYY-MM-DDTHH:MM.")
  .describe(
    "When the reminder is due, as the wall-clock time the user means in their own time zone: YYYY-MM-DDTHH:MM, 24-hour, no seconds and no offset, for example 2026-12-11T09:00. Never UTC and never converted. Work out days like `tomorrow` or `Friday` from `local_time_now` in reminders-status. At least one minute and at most one year ahead.",
  );

export const repeat = z
  .object({
    every: z
      .enum(["daily", "weekdays", "weekly", "monthly", "yearly"])
      .describe(
        "How often it comes back, counted from `due_local`: `daily`; `weekdays` (Monday to Friday); `weekly` (the same weekday); `monthly` (the same day of the month); `yearly`.",
      ),
    until: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
      .nullable()
      .optional()
      .describe(
        "The last day it may arrive, as YYYY-MM-DD in the user's time zone. Leave it out to repeat with no end.",
      ),
  })
  .nullable()
  .optional();
