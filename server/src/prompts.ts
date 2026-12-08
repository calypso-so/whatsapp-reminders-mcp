import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export const GET_STARTED_PROMPT = "reminders-get-started";

const PROMPTS = [
  {
    name: GET_STARTED_PROMPT,
    title: "Get started with Remind Me on WhatsApp",
    description:
      "Link your WhatsApp and confirm your time zone if they are not yet, then see three reminders to try.",
    text: [
      "Call reminders-status first.",
      "If it returns no `next_step`, reminders are ready: tell me in two sentences the last four digits of the linked number, my time zone with the time there now, and how many of this month's reminders are used; then offer three things I could ask next: a reminder for tomorrow morning, one that repeats every week, and a look at what is already set.",
      "If no WhatsApp number is linked: call reminders-connect, show me the image and the link it returns and say its `next_step` as written. Never ask me for a phone number or a code. When I say it is done, call reminders-status again and go on from what it returns.",
      "If a number is linked and the time zone is not confirmed: say the `next_step` from reminders-status as written; it asks whether the time shown is right. When I say yes, call reminders-set-time-zone with that zone and `confirmed_by_user` true. When I say no, ask which city I am in, call it with `confirmed_by_user` false to show me the time there, and save it only after my yes.",
      "For any other `next_step`, tell me it as written and stop.",
      "Call a tool once per thing I say, never on a timer. If I already asked for a reminder in this conversation, set it once the set-up is finished, without asking me again.",
    ].join(" "),
  },
] as const;

/** The starter a client shows as a slash command or a suggestion. */
export function registerPrompts(server: McpServer): void {
  for (const prompt of PROMPTS) {
    server.registerPrompt(
      prompt.name,
      { title: prompt.title, description: prompt.description },
      async () => ({
        messages: [
          {
            role: "user" as const,
            content: { type: "text" as const, text: prompt.text },
          },
        ],
      }),
    );
  }
}
