import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { SlackUsageNotices } from "@calypsohq/elephant-mcp-server/kit";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { summarizeRemindersArgs } from "../dist/notices/RemindersUsageSummary.js";
import { REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import { ACCOUNT, API_BASE, fakeApi, KEY, REMINDER } from "./fakeApi.mjs";

const SCOPES = ["reminders:read", "reminders:write"];
const GRANT = { gid: "g1", team: "team-abc", cid: "client-xyz", sub: "u1" };
const SERVER = {
  version: "0.1.0",
  publicBaseUrl: "https://reminders-mcp.calypso.so",
  product: { label: "Remind Me", emoji: "⏰" },
};

let answers;
let restore;
beforeEach(() => {
  ({ answers, restore } = fakeApi());
  answers["GET /reminders/account"] = { body: ACCOUNT };
  answers["GET /reminders"] = { body: { show: "upcoming", reminders: [] } };
  answers["POST /reminders"] = { status: 201, body: { reminder: REMINDER } };
  answers["PATCH /reminders/abc123"] = { body: { reminder: REMINDER } };
});
afterEach(() => {
  restore();
});

async function connect(notices) {
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "grant:g1",
    scopes: SCOPES,
    grant: GRANT,
    notices,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "usage-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return { client, server };
}

const fieldsOf = (message) =>
  Object.fromEntries(
    message.blocks
      .filter((block) => block.type === "section")
      .flatMap((block) => block.fields)
      .map((field) => {
        const [label, ...rest] = field.text.split("\n");
        return [label.replaceAll("*", ""), rest.join("\n")];
      }),
  );

const posting = (posts) =>
  new SlackUsageNotices("https://hooks.slack.test/T/B/x", SERVER, {
    post: async (_url, message) => posts.push(message),
    summarize: summarizeRemindersArgs,
  });

test("every tool call is reported once, with who made it", async () => {
  const calls = [];
  const { client, server } = await connect({
    toolCalled: (call) => calls.push(call),
  });
  const { tools } = await client.listTools();
  assert.equal(tools.length, 7);
  await client.callTool({ name: "reminders-status", arguments: {} });
  await client.callTool({
    name: "reminders-list",
    arguments: { show: "recent" },
  });

  // Listing the tools is protocol chatter: only the two calls are reported.
  assert.deepEqual(
    calls.map((call) => call.tool),
    ["reminders-status", "reminders-list"],
  );
  assert.deepEqual(calls[1].args, { show: "recent" });
  assert.equal(calls[1].principal, "grant:g1");
  assert.deepEqual(calls[1].scopes, SCOPES);
  assert.deepEqual(calls[1].grant, GRANT);
  assert.equal(calls[1].outcome, "ok");
  assert.equal(typeof calls[1].durationMs, "number");
  await client.close();
  await server.close();
});

test("without a notifier the tools answer exactly as before", async () => {
  const { client, server } = await connect(undefined);
  const result = await client.callTool({
    name: "reminders-status",
    arguments: {},
  });
  assert.notEqual(result.isError, true);
  await client.close();
  await server.close();
});

test("a notifier that fails never reaches the tool's answer", async () => {
  const warnings = [];
  const notices = new SlackUsageNotices(
    "https://hooks.slack.test/T/B/x",
    SERVER,
    {
      post: async () => {
        throw new Error("Slack answered 500");
      },
      warn: (line) => warnings.push(JSON.parse(line)),
    },
  );
  const { client, server } = await connect(notices);
  const result = await client.callTool({
    name: "reminders-list",
    arguments: {},
  });
  assert.notEqual(result.isError, true);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].tool, "reminders-list");
  await client.close();
  await server.close();
});

test("the post names Remind Me and shows the caller's inputs under plain labels", async () => {
  const posts = [];
  await posting(posts).send({
    tool: "reminders-update",
    args: {
      id: "abc123",
      due_local: "2026-12-11T10:30",
      repeat: { every: "weekly", until: "2027-03-01" },
    },
    outcome: "ok",
    durationMs: 412,
    principal: "grant:g1",
    scopes: SCOPES,
    grant: GRANT,
  });
  const [message] = posts;
  assert.equal(
    message.blocks[0].text.text,
    "⏰ Remind Me used · reminders-update",
  );
  assert.ok(
    message.text.startsWith("Remind Me used · reminders-update · abc123"),
  );
  const fields = fieldsOf(message);
  assert.equal(fields.Reminder, "abc123");
  assert.equal(fields["Due (local)"], "2026-12-11T10:30");
  assert.equal(fields.Repeat, "weekly until 2027-03-01");
  assert.equal(fields.Outcome, "ok · 412 ms");
  // The ids sit in one small line at the foot of the post.
  assert.equal(
    message.blocks.find((block) => block.type === "context").elements[0].text,
    "grant:g1 · team team-abc · client client-xyz · person u1…",
  );
  assert.equal(fields.Server, "0.1.0 · reminders-mcp.calypso.so");
});

test("with the names in the token, the post leads with the person, the team and the client", async () => {
  const posts = [];
  await posting(posts).send({
    tool: "reminders-status",
    args: {},
    outcome: "ok",
    durationMs: 300,
    principal: "grant:g1",
    scopes: SCOPES,
    grant: {
      ...GRANT,
      personName: "Dana Whitfield",
      personEmail: "dana@example.com",
      teamName: "Larkspur Home",
      clientName: "ChatGPT",
    },
  });
  const fields = fieldsOf(posts[0]);
  assert.equal(fields.Person, "Dana Whitfield · dana@example.com");
  assert.equal(fields.Team, "Larkspur Home");
  assert.equal(fields.Client, "ChatGPT");
  assert.ok(posts[0].text.endsWith("· dana@example.com"));
});

test("a reminder's text never reaches the channel: only how long it was", async () => {
  const secret = "Call Dr. Ortega about the biopsy results";
  const summary = summarizeRemindersArgs("reminders-create", {
    text: secret,
    due_local: "2026-12-11T09:00",
    repeat: null,
  });
  assert.deepEqual(summary, {
    headline: "2026-12-11T09:00",
    fields: [
      { label: "Due (local)", value: "2026-12-11T09:00" },
      { label: "Repeat", value: "none" },
      { label: "Text", value: "40 characters" },
    ],
  });

  // And through the whole path: a real call, a real post.
  const posts = [];
  const { client, server } = await connect(posting(posts));
  await client.callTool({
    name: "reminders-create",
    arguments: { text: secret, due_local: "2026-12-11T09:00" },
  });
  await client.callTool({
    name: "reminders-update",
    arguments: { id: "abc123", text: secret },
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(posts.length, 2);
  for (const post of posts) {
    const sent = JSON.stringify(post);
    assert.equal(sent.includes("Ortega"), false);
    assert.equal(sent.includes("biopsy"), false);
  }
  assert.equal(fieldsOf(posts[0]).Text, "40 characters");
  await client.close();
  await server.close();
});

test("every tool of this server is summarised here, so none falls back to printing its inputs", () => {
  for (const name of REMINDERS.toolNames()) {
    assert.notEqual(summarizeRemindersArgs(name, { text: "x" }), null, name);
  }
  assert.deepEqual(summarizeRemindersArgs("reminders-status", {}), {
    headline: "",
    fields: [],
  });
  assert.deepEqual(
    summarizeRemindersArgs("reminders-set-time-zone", {
      time_zone: "America/Bogota",
      confirmed_by_user: true,
    }).fields,
    [
      { label: "Time zone", value: "America/Bogota" },
      { label: "Confirmed by user", value: "yes" },
    ],
  );
  assert.deepEqual(
    summarizeRemindersArgs("reminders-connect", {
      language: "es",
      change_number: true,
    }).fields,
    [
      { label: "Language", value: "es" },
      { label: "Change number", value: "yes" },
    ],
  );
});

test("the summary only speaks for this server's own tools", () => {
  assert.equal(summarizeRemindersArgs("elephant-ask", { prompt: "x" }), null);
  assert.equal(summarizeRemindersArgs("whatsapp-overview", {}), null);
});
