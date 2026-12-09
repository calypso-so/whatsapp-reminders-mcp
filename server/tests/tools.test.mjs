import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import {
  ACCOUNT,
  API_BASE,
  fakeApi,
  KEY,
  LINK,
  REMINDER,
  refusal,
  UNLINKED,
} from "./fakeApi.mjs";

const BOTH = ["reminders:read", "reminders:write"];

/** What the reminders API answers, by "METHOD /path"; a test swaps in what it needs. */
let answers;
/** Every call the tools made to the reminders API. */
let calls;
let restore;

beforeEach(() => {
  ({ answers, calls, restore } = fakeApi());
});

afterEach(() => {
  restore();
});

async function connect(scopes, key = KEY) {
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: key, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "key:test",
    scopes,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "tools-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const words = (result) => result.content.find((part) => part.type === "text");
const json = (result) => JSON.parse(words(result).text);
const call = (client, name, args = {}) =>
  client.callTool({ name, arguments: args });

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
};
const IDEMPOTENT = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};
// Replaces what the person had set: a client asks before it runs.
const OVERWRITES = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
};

test("it publishes the get-started starter", async () => {
  const client = await connect();
  const { prompts } = await client.listPrompts();
  assert.deepEqual(
    prompts.map((prompt) => prompt.name),
    ["reminders-get-started"],
  );
  assert.equal(prompts[0].title, "Get started with Remind Me on WhatsApp");
  const starter = await client.getPrompt({ name: "reminders-get-started" });
  const { role, content } = starter.messages[0];
  assert.equal(role, "user");
  // The set-up in order: look, link, confirm the zone.
  const steps = [
    "reminders-status",
    "reminders-connect",
    "reminders-set-time-zone",
  ];
  const places = steps.map((step) => content.text.indexOf(step));
  assert.ok(places.every((place) => place >= 0));
  assert.deepEqual(
    places,
    [...places].sort((a, b) => a - b),
  );
  assert.match(content.text, /Never ask me for a phone number or a code/);
  await client.close();
});

test("a caller who may only read gets the starter too", async () => {
  const client = await connect(["reminders:read"]);
  const { prompts } = await client.listPrompts();
  assert.equal(prompts.length, 1);
  await client.close();
});

test("it offers seven tools, each with the hints the plan gives it", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => [tool.name, tool.annotations]),
    [
      ["reminders-status", READ_ONLY],
      ["reminders-connect", IDEMPOTENT],
      ["reminders-set-time-zone", OVERWRITES],
      [
        "reminders-create",
        {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      ],
      ["reminders-list", READ_ONLY],
      ["reminders-update", OVERWRITES],
      ["reminders-cancel", OVERWRITES],
    ],
  );
  for (const tool of tools) {
    assert.ok(tool.title && tool.description.length > 60, tool.name);
    // It messages only the person: no tool is named for anything else.
    assert.doesNotMatch(tool.name, /send|message|reply|chat|read-/);
  }
  await client.close();
});

test("the read scope unlocks the two tools that look, the write scope the five that change", async () => {
  const reader = await connect(["reminders:read"]);
  assert.deepEqual(
    (await reader.listTools()).tools.map((tool) => tool.name),
    ["reminders-status", "reminders-list"],
  );
  await reader.close();

  const full = await connect(BOTH);
  assert.equal((await full.listTools()).tools.length, 7);
  await full.close();
});

test("every connection is told the same thing, word for word", async () => {
  const told = [];
  for (const scopes of [undefined, ["reminders:read"], BOTH]) {
    const client = await connect(scopes);
    told.push(client.getInstructions());
    await client.close();
  }
  assert.equal(told[0], told[1]);
  assert.equal(told[1], told[2]);
});

test("the instructions describe the server and how its tools are used", async () => {
  const client = await connect(BOTH);
  const instructions = client.getInstructions();
  assert.match(
    instructions,
    /^Remind Me on WhatsApp by Calypso sets reminders/,
  );
  assert.match(instructions, /Start with reminders-status/);
  assert.match(instructions, /a phone number or a code is never typed/);
  assert.match(instructions, /say its next_step as written/);
  assert.match(instructions, /showing the current time there/);
  assert.match(instructions, /wall-clock time \(due_local/);
  assert.match(instructions, /never as UTC/);
  assert.match(instructions, /read back when the reminder is due and its `in`/);
  // The directory's review asks that a request it cannot serve calls nothing.
  assert.match(instructions, /It messages only the user/);
  assert.match(instructions, /cannot message anyone else/);
  assert.match(instructions, /do not call a tool/);
  for (const name of REMINDERS.toolNames()) {
    assert.ok(instructions.includes(name), `${name} is named`);
  }
  // No orders about the assistant's own words: a directory holds every tool
  // update back for those.
  assert.doesNotMatch(instructions, /name no |of your own|call it theirs/i);
  assert.doesNotMatch(instructions, /Elephant|WhatsApp Agent/);
  await client.close();
});

test("each tool asks the one route that answers it, as the caller", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: UNLINKED };
  answers["POST /reminders/account/link"] = { body: LINK };
  answers["PUT /reminders/account/time-zone"] = {
    body: {
      time_zone: "America/Bogota",
      time_zone_confirmed: true,
      local_time_now: "2026-12-06T15:42",
      utc_offset: "-05:00",
      reminders_moved: 0,
    },
  };
  answers["GET /reminders"] = { body: { show: "recent", reminders: [] } };
  answers["POST /reminders"] = {
    status: 201,
    body: { reminder: REMINDER, usage: ACCOUNT.usage },
  };
  answers["PATCH /reminders/abc123"] = { body: { reminder: REMINDER } };
  answers["DELETE /reminders/abc123"] = {
    body: { reminder: { ...REMINDER, state: "cancelled" } },
  };
  const cases = [
    ["reminders-status", {}, [{ method: "GET", path: "/reminders/account" }]],
    [
      "reminders-connect",
      { language: "es" },
      [
        { method: "GET", path: "/reminders/account" },
        {
          method: "POST",
          path: "/reminders/account/link",
          body: { locale: "es" },
        },
      ],
    ],
    [
      "reminders-set-time-zone",
      { time_zone: "America/Bogota", confirmed_by_user: true },
      [
        {
          method: "PUT",
          path: "/reminders/account/time-zone",
          body: { time_zone: "America/Bogota", confirmed_by_user: true },
        },
      ],
    ],
    [
      "reminders-list",
      { show: "recent" },
      [{ method: "GET", path: "/reminders", query: { show: "recent" } }],
    ],
    ["reminders-list", {}, [{ method: "GET", path: "/reminders" }]],
    [
      "reminders-create",
      {
        text: "Send the report",
        due_local: "2026-12-07T08:00",
        repeat: { every: "weekly", until: "2027-03-01" },
      },
      [
        {
          method: "POST",
          path: "/reminders",
          body: {
            text: "Send the report",
            due_local: "2026-12-07T08:00",
            repeat: { every: "weekly", until: "2027-03-01" },
          },
        },
      ],
    ],
    [
      "reminders-update",
      { id: "abc123", due_local: "2026-12-11T10:30" },
      [
        {
          method: "PATCH",
          path: "/reminders/abc123",
          body: { due_local: "2026-12-11T10:30" },
        },
      ],
    ],
    [
      "reminders-cancel",
      { id: "abc123" },
      [{ method: "DELETE", path: "/reminders/abc123" }],
    ],
  ];
  for (const [name, args, expected] of cases) {
    calls.length = 0;
    const result = await call(client, name, args);
    assert.notEqual(result.isError, true, `${name}: ${words(result).text}`);
    assert.deepEqual(
      calls.map(({ idempotencyKey: _key, ...rest }) => rest),
      expected.map((one) => ({
        method: one.method,
        path: one.path,
        query: one.query ?? {},
        authorization: `Bearer ${KEY}`,
        ...(one.body ? { body: one.body } : {}),
      })),
      name,
    );
  }
  await client.close();
});

test("a reminder id cannot reach another route", async () => {
  const client = await connect(BOTH);
  await call(client, "reminders-cancel", { id: "../account/link?x=1" });
  assert.equal(calls[0].path, "/reminders/..%2Faccount%2Flink%3Fx%3D1");
  assert.deepEqual(calls[0].query, {});
  await client.close();
});

test("status is the account's facts and, when something is missing, the one next step", async () => {
  const client = await connect(BOTH);

  answers["GET /reminders/account"] = { body: ACCOUNT };
  const ready = json(await call(client, "reminders-status"));
  assert.deepEqual(ready, ACCOUNT);
  assert.equal("next_step" in ready, false);

  answers["GET /reminders/account"] = { body: UNLINKED };
  const unlinked = json(await call(client, "reminders-status"));
  assert.equal(unlinked.linked, false);
  assert.match(unlinked.next_step, /^No WhatsApp number is linked yet/);
  assert.match(unlinked.next_step, /You never type a phone number or a code/);

  answers["GET /reminders/account"] = {
    body: {
      ...ACCOUNT,
      time_zone: null,
      time_zone_confirmed: false,
      suggested_time_zone: "America/Bogota",
      suggestion_source: "phone_country",
      can_create: false,
      blocked_reason: "time_zone_unconfirmed",
    },
  };
  const unconfirmed = json(await call(client, "reminders-status"));
  assert.equal(unconfirmed.suggested_time_zone, "America/Bogota");
  assert.equal(
    unconfirmed.next_step,
    "Before the first reminder I need to confirm your time zone. I have you in Bogota (UTC−5), where it is 3:42 pm now, Sunday 6 December. Is that right? If it is not, tell me the city you are in.",
  );
  await client.close();
});

test("status carries the named facts and nothing the API adds", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = {
    body: {
      ...ACCOUNT,
      uid: "user-1",
      team_id: "team-1",
      wa_id: "573001234756",
      phone_e164: "+573001234756",
    },
  };
  const result = await call(client, "reminders-status");
  assert.deepEqual(json(result), ACCOUNT);
  assert.doesNotMatch(words(result).text, /573001234756|user-1|team-1/);
  await client.close();
});

test("status and connect take nothing a phone number or a code could be typed into", async () => {
  const client = await connect(BOTH);
  const { tools } = await client.listTools();
  const inputs = (name) =>
    tools.find((tool) => tool.name === name).inputSchema.properties ?? {};
  assert.deepEqual(inputs("reminders-status"), {});
  const connectInputs = inputs("reminders-connect");
  assert.deepEqual(Object.keys(connectInputs), ["language", "change_number"]);
  assert.deepEqual(connectInputs.language.enum, ["en", "es", "pt"]);
  assert.equal(connectInputs.change_number.type, "boolean");
  await client.close();
});

test("a status the API cannot tell is an error, not a guess", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: { linked: true } };
  const result = await call(client, "reminders-status");
  assert.equal(result.isError, true);
  assert.match(words(result).text, /Could not read the reminders status/);
  await client.close();
});

test("connect hands over the link, the seconds it is good for and the words to say", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: UNLINKED };
  answers["POST /reminders/account/link"] = { body: LINK };
  const result = await call(client, "reminders-connect");
  assert.deepEqual(
    result.content.map((part) => part.type),
    ["image", "text"],
  );
  assert.deepEqual(json(result), {
    state: "waiting_for_message",
    wa_link: LINK.wa_link,
    valid_for_seconds: 900,
    next_step:
      'Open this link on your phone, or scan the QR code with your phone\'s camera. WhatsApp opens with a message already written: press send, then tap "Turn on reminders" in the reply. The link is good for 15 minutes. Come back here and tell me when it is done. You do not need to type a phone number or a code.',
  });
  // With no language given, the account's own language decides.
  assert.deepEqual(calls[1].body, { locale: "en" });

  // An account with no language leaves it to the API's default.
  calls.length = 0;
  answers["GET /reminders/account"] = { body: { ...UNLINKED, locale: null } };
  await call(client, "reminders-connect");
  assert.deepEqual(calls[1].body, {});
  await client.close();
});

test("connect names the button in the language of the link", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: { ...UNLINKED, locale: "pt" } };
  answers["POST /reminders/account/link"] = { body: LINK };
  const fromAccount = json(await call(client, "reminders-connect"));
  assert.deepEqual(calls[1].body, { locale: "pt" });
  assert.match(fromAccount.next_step, /tap "Ativar lembretes"/);

  calls.length = 0;
  const asked = json(
    await call(client, "reminders-connect", { language: "es" }),
  );
  assert.deepEqual(calls[1].body, { locale: "es" });
  assert.match(asked.next_step, /tap "Activar recordatorios"/);
  await client.close();
});

test("once the message arrived, connect says only the button is left", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = {
    body: { ...UNLINKED, state: "pending" },
  };
  answers["POST /reminders/account/link"] = {
    body: { ...LINK, state: "messaged", valid_for_seconds: 512 },
  };
  const answer = json(await call(client, "reminders-connect"));
  assert.equal(answer.state, "waiting_for_button");
  assert.equal(answer.valid_for_seconds, 512);
  assert.match(answer.next_step, /^Your message arrived\./);
  assert.match(answer.next_step, /tap "Turn on reminders" in the reply/);
  await client.close();
});

test("a number that is already linked gets no new link unless the person asks to change it", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: ACCOUNT };
  answers["POST /reminders/account/link"] = { body: LINK };
  const result = await call(client, "reminders-connect");
  assert.deepEqual(
    result.content.map((part) => part.type),
    ["text"],
  );
  assert.deepEqual(json(result), {
    state: "linked",
    phone_last4: "4756",
    next_step:
      "The WhatsApp number ending in 4756 is already linked. There is nothing to do. To move your reminders to a different number, tell me and I will show a new link.",
  });
  assert.deepEqual(
    calls.map((one) => one.method),
    ["GET"],
  );

  const moving = await call(client, "reminders-connect", {
    change_number: true,
  });
  assert.equal(json(moving).wa_link, LINK.wa_link);
  assert.equal(moving.content[0].type, "image");
  await client.close();
});

test("a linked number that sent STOP is told about START, not handed a link", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = {
    body: {
      ...ACCOUNT,
      state: "stopped",
      can_create: false,
      blocked_reason: "stopped",
    },
  };
  const answer = json(await call(client, "reminders-connect"));
  assert.equal(answer.state, "linked");
  assert.match(answer.next_step, /Reply START in that WhatsApp chat/);
  assert.equal(calls.length, 1);
  await client.close();
});

test("with reminders switched off, connect says so and asks for no link", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = {
    body: { ...UNLINKED, blocked_reason: "reminders_disabled" },
  };
  const answer = json(await call(client, "reminders-connect"));
  assert.equal(answer.state, "unavailable");
  assert.match(answer.next_step, /^Reminders are switched off for now/);
  assert.equal(calls.length, 1);
  await client.close();
});

test("a link that is not a WhatsApp link is never shown", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders/account"] = { body: UNLINKED };
  answers["POST /reminders/account/link"] = {
    body: { ...LINK, wa_link: "https://example.test/phish" },
  };
  const result = await call(client, "reminders-connect");
  assert.equal(result.isError, true);
  assert.equal(result.content.length, 1);
  await client.close();
});

test("asked without the person's yes, the time zone tool only reads the clock there", async () => {
  const client = await connect(BOTH);
  const answer = json(
    await call(client, "reminders-set-time-zone", {
      time_zone: "America/Chicago",
      confirmed_by_user: false,
    }),
  );
  assert.equal(calls.length, 0, "nothing is saved and nothing is asked");
  assert.equal(answer.time_zone, "America/Chicago");
  assert.equal(answer.time_zone_confirmed, false);
  assert.match(answer.local_time_now, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.match(answer.utc_offset, /^-0[56]:00$/);
  assert.match(
    answer.next_step,
    /^I have you in Chicago \(UTC−[56]\), where it is \d{1,2}:\d{2} [ap]m now, \w+ \d{1,2} \w+\. Is that right\?$/,
  );

  const wrong = await call(client, "reminders-set-time-zone", {
    time_zone: "EST",
    confirmed_by_user: false,
  });
  assert.equal(wrong.isError, true);
  assert.match(words(wrong).text, /not a time zone name this service knows/);
  assert.equal(calls.length, 0);
  await client.close();
});

test("with the person's yes, the zone is saved and the moved reminders are counted", async () => {
  const client = await connect(BOTH);
  answers["PUT /reminders/account/time-zone"] = {
    body: {
      time_zone: "Europe/Madrid",
      time_zone_confirmed: true,
      local_time_now: "2026-12-06T21:42",
      utc_offset: "+01:00",
      reminders_moved: 2,
    },
  };
  const answer = json(
    await call(client, "reminders-set-time-zone", {
      time_zone: "Europe/Madrid",
      confirmed_by_user: true,
    }),
  );
  assert.deepEqual(answer, {
    time_zone: "Europe/Madrid",
    time_zone_confirmed: true,
    local_time_now: "2026-12-06T21:42",
    utc_offset: "+01:00",
    reminders_moved: 2,
    next_step:
      "Your time zone is set to Madrid (UTC+1), where it is 9:42 pm now, Sunday 6 December. 2 pending reminders moved so they keep their clock time there. Reminder times are read in that zone from now on.",
  });
  await client.close();
});

test("a new reminder comes back with when it is due, in words, and what to read back", async () => {
  const client = await connect(BOTH);
  answers["POST /reminders"] = {
    status: 201,
    body: {
      reminder: REMINDER,
      usage: { month: "2026-12", created: 4, included: 20 },
    },
  };
  const answer = json(
    await call(client, "reminders-create", {
      text: "Call Ana about the quote",
      due_local: "2026-12-11T09:00",
    }),
  );
  assert.deepEqual(answer, {
    created: true,
    id: "abc123",
    text: "Call Ana about the quote",
    state: "scheduled",
    due_local: "2026-12-11T09:00",
    due_utc: "2026-12-11T14:00:00Z",
    time_zone: "America/Bogota",
    repeat: null,
    in: "in 6 days 17 hours",
    sent_at: null,
    acknowledged: false,
    failure: null,
    usage: { month: "2026-12", created: 4, included: 20 },
    next_step:
      "Set. I will remind you on WhatsApp on Friday 11 December 2026 at 9:00 am (Bogota time), in 6 days 17 hours.",
  });
  // The wire carries the wall-clock time as given, and an explicit no-repeat.
  assert.deepEqual(calls[0].body, {
    text: "Call Ana about the quote",
    due_local: "2026-12-11T09:00",
    repeat: null,
  });
  await client.close();
});

test("a repeating reminder is read back with its cycle, and the last free ones are counted down", async () => {
  const client = await connect(BOTH);
  answers["POST /reminders"] = {
    status: 201,
    body: {
      reminder: {
        ...REMINDER,
        text: "Send the report",
        due_local: "2026-12-07T08:00",
        repeat: { every: "weekly", until: "2027-03-01" },
        in_seconds: 58_680,
      },
      usage: { month: "2026-12", created: 18, included: 20 },
    },
  };
  const answer = json(
    await call(client, "reminders-create", {
      text: "Send the report",
      due_local: "2026-12-07T08:00",
      repeat: { every: "weekly", until: "2027-03-01" },
    }),
  );
  assert.equal(
    answer.next_step,
    "Set. I will remind you on WhatsApp on Monday 7 December 2026 at 8:00 am (Bogota time), in 16 hours 18 minutes. After that it repeats every week, until 1 March 2027. You have 2 of this month's 20 free reminders left.",
  );
  await client.close();
});

test("creating sends a key that makes the same request safe to repeat", async () => {
  const client = await connect(BOTH);
  answers["POST /reminders"] = { body: { reminder: REMINDER } };
  const ask = { text: "Call Ana", due_local: "2026-12-11T09:00" };
  await call(client, "reminders-create", ask);
  await call(client, "reminders-create", ask);
  await call(client, "reminders-create", { ...ask, text: "Call Luis" });
  const keys = calls.map((one) => one.idempotencyKey);
  assert.match(keys[0], /^rm-[0-9a-f]{64}$/);
  assert.ok(keys[0].length <= 128);
  assert.equal(keys[0], keys[1], "the same reminder, the same key");
  assert.notEqual(keys[0], keys[2], "another reminder, another key");
  await client.close();

  // Another caller asking for the same reminder never shares the key.
  const other = await connect(BOTH, "sk-fedcba98765432100000");
  await call(other, "reminders-create", ask);
  assert.notEqual(calls.at(-1).idempotencyKey, keys[0]);
  // Nothing of the reminder or of the caller's key can be read from it.
  assert.doesNotMatch(calls.at(-1).idempotencyKey, /Ana|fedcba|sk-/);
  await other.close();
});

test("asking again for a reminder that was cancelled sets a new one", async () => {
  const client = await connect(BOTH);
  const cancelled = { ...REMINDER, id: "old1", state: "cancelled" };
  const fresh = { ...REMINDER, id: "new2" };
  let first;
  answers["POST /reminders"] = (one) => {
    first ??= one.idempotencyKey;
    return {
      body: {
        reminder: one.idempotencyKey === first ? cancelled : fresh,
      },
    };
  };
  const answer = json(
    await call(client, "reminders-create", {
      text: REMINDER.text,
      due_local: REMINDER.due_local,
    }),
  );
  assert.equal(answer.created, true);
  assert.equal(answer.id, "new2");
  assert.equal(calls.length, 2);
  assert.equal(calls[1].idempotencyKey, `${calls[0].idempotencyKey}-old1`);
  await client.close();
});

test("an account that is not ready creates nothing and is told its next step", async () => {
  const client = await connect(BOTH);
  const unconfirmed = {
    ...ACCOUNT,
    time_zone: null,
    time_zone_confirmed: false,
    suggested_time_zone: null,
    local_time_now: null,
    utc_offset: null,
    can_create: false,
    blocked_reason: "time_zone_unconfirmed",
  };
  const cases = [
    ["not_linked", 409, UNLINKED, /^No WhatsApp number is linked yet/],
    [
      "time_zone_unconfirmed",
      409,
      unconfirmed,
      /^Before the first reminder I need your time zone\. Which city are you in\?/,
    ],
    [
      "stopped",
      409,
      { ...ACCOUNT, state: "stopped", blocked_reason: "stopped" },
      /ending in 4756, because STOP was sent from it\. Reply START/,
    ],
    [
      "monthly_limit",
      429,
      {
        ...ACCOUNT,
        usage: { month: "2026-12", created: 20, included: 20 },
        blocked_reason: "monthly_limit",
      },
      /^This month's 20 free reminders are used \(20 of 20\)\. New ones can be set from 1 January/,
    ],
    [
      "service_paused",
      503,
      { ...ACCOUNT, blocked_reason: "service_paused" },
      /^Reminders are paused on our side/,
    ],
    [
      "reminders_disabled",
      503,
      { ...ACCOUNT, blocked_reason: "reminders_disabled" },
      /^Reminders are switched off for now/,
    ],
  ];
  for (const [code, status, account, expected] of cases) {
    answers["POST /reminders"] = refusal(status, code);
    answers["GET /reminders/account"] = { body: account };
    const result = await call(client, "reminders-create", {
      text: "Call Ana",
      due_local: "2026-12-11T09:00",
    });
    assert.notEqual(result.isError, true, code);
    const answer = json(result);
    assert.equal(answer.created, false, code);
    assert.equal(answer.reason, code);
    assert.match(answer.next_step, expected, code);
  }

  // The account cannot be read either: the refusal still has its sentence.
  answers["POST /reminders"] = refusal(409, "not_linked");
  answers["GET /reminders/account"] = { status: 500, body: {} };
  const blind = json(
    await call(client, "reminders-create", {
      text: "Call Ana",
      due_local: "2026-12-11T09:00",
    }),
  );
  assert.match(blind.next_step, /Link one first with reminders-connect/);
  await client.close();
});

test("a refusal reaches the model as a plain sentence, never as a code", async () => {
  const client = await connect(BOTH);
  const cases = [
    [
      "reminders-create",
      { text: "Call Ana", due_local: "2028-01-01T09:00" },
      "POST /reminders",
      refusal(422, "due_too_far"),
      "Could not set the reminder. That time is more than a year away. A reminder can be set up to one year ahead.",
    ],
    [
      "reminders-create",
      { text: "Call Ana", due_local: "2026-12-06T15:42" },
      "POST /reminders",
      refusal(422, "due_too_soon"),
      "Could not set the reminder. That time is less than a minute away or already past. Pick a time at least one minute from now.",
    ],
    [
      "reminders-create",
      { text: "Call Ana", due_local: "2026-12-11T09:00" },
      "POST /reminders",
      refusal(409, "too_many_pending"),
      "Could not set the reminder. There are already 50 reminders waiting, which is the most allowed. Cancel one that is no longer needed, then set this one.",
    ],
    [
      "reminders-update",
      { id: "abc123", text: "Call Luis" },
      "PATCH /reminders/abc123",
      refusal(409, "not_pending"),
      "Could not change the reminder. That reminder can no longer be changed or cancelled: it was already sent, is being sent right now, or failed.",
    ],
    [
      "reminders-cancel",
      { id: "nope" },
      "DELETE /reminders/nope",
      refusal(404, "reminder_not_found"),
      "Could not cancel the reminder. There is no reminder with that id. List the reminders with reminders-list and use an id from the list.",
    ],
    [
      "reminders-set-time-zone",
      { time_zone: "Mars/Olympus", confirmed_by_user: true },
      "PUT /reminders/account/time-zone",
      refusal(422, "invalid_time_zone"),
      "Could not set the time zone. That is not a time zone name this service knows. Use the IANA name for the user's city, for example America/Bogota or Europe/Madrid.",
    ],
  ];
  for (const [name, args, route, answer, expected] of cases) {
    answers[route] = answer;
    const result = await call(client, name, args);
    assert.equal(result.isError, true, name);
    assert.equal(words(result).text, expected);
  }
  await client.close();
});

test("a failure the API gives no known code for keeps the API's own message", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders"] = refusal(403, "forbidden", "Missing capability.");
  const result = await call(client, "reminders-list");
  assert.equal(result.isError, true);
  assert.match(words(result).text, /^Error: Could not list the reminders\./);
  assert.match(words(result).text, /forbidden: Missing capability\./);
  await client.close();
});

test("the list says when each reminder is due in words, and why one failed", async () => {
  const client = await connect(BOTH);
  answers["GET /reminders"] = {
    body: {
      show: "upcoming",
      time_zone: "America/Bogota",
      local_time_now: "2026-12-06T15:42",
      pending_count: 2,
      reminders: [
        { ...REMINDER, in_seconds: 2700, lease_token: "secret" },
        {
          ...REMINDER,
          id: "def456",
          state: "failed",
          in_seconds: null,
          failure: "missed",
        },
      ],
    },
  };
  const answer = json(await call(client, "reminders-list"));
  assert.equal(answer.pending_count, 2);
  assert.equal(answer.local_time_now, "2026-12-06T15:42");
  assert.equal(answer.reminders[0].in, "in 45 minutes");
  assert.equal("in_seconds" in answer.reminders[0], false);
  assert.equal("lease_token" in answer.reminders[0], false);
  assert.equal("in" in answer.reminders[1], false);
  assert.equal(
    answer.reminders[1].failure_note,
    "It could not be sent within 24 hours of its time, so it was not sent.",
  );
  await client.close();
});

test("a change sends only what changes, and a cleared repeat travels as null", async () => {
  const client = await connect(BOTH);
  answers["PATCH /reminders/abc123"] = { body: { reminder: REMINDER } };
  const cleared = json(
    await call(client, "reminders-update", { id: "abc123", repeat: null }),
  );
  assert.deepEqual(calls[0].body, { repeat: null });
  assert.equal(cleared.updated, true);
  assert.equal(cleared.in, "in 6 days 17 hours");

  await call(client, "reminders-update", {
    id: "abc123",
    text: "Call Luis",
    repeat: { every: "daily" },
  });
  assert.deepEqual(calls[1].body, {
    text: "Call Luis",
    repeat: { every: "daily", until: null },
  });

  const nothing = await call(client, "reminders-update", { id: "abc123" });
  assert.equal(nothing.isError, true);
  assert.match(words(nothing).text, /Nothing to change/);
  assert.equal(calls.length, 2, "the API is not asked to change nothing");
  await client.close();
});

test("a cancelled reminder comes back so the model can say which one it was", async () => {
  const client = await connect(BOTH);
  answers["DELETE /reminders/abc123"] = {
    body: { reminder: { ...REMINDER, state: "cancelled", in_seconds: null } },
  };
  const answer = json(await call(client, "reminders-cancel", { id: "abc123" }));
  assert.equal(answer.cancelled, true);
  assert.equal(answer.state, "cancelled");
  assert.equal(answer.text, "Call Ana about the quote");
  assert.equal("in" in answer, false);
  await client.close();
});

test("it refuses inputs the API would refuse, before calling it", async () => {
  const client = await connect(BOTH);
  const refused = [
    [
      "reminders-create",
      { text: "Call Ana", due_local: "2026-12-11T14:00:00Z" },
    ],
    ["reminders-create", { text: "Call Ana", due_local: "Friday at 9" }],
    ["reminders-create", { text: "", due_local: "2026-12-11T09:00" }],
    [
      "reminders-create",
      {
        text: "Call Ana",
        due_local: "2026-12-11T09:00",
        repeat: { every: "hourly" },
      },
    ],
    ["reminders-list", { show: "all" }],
    ["reminders-cancel", {}],
    ["reminders-set-time-zone", { time_zone: "America/Bogota" }],
    ["reminders-connect", { language: "fr" }],
  ];
  for (const [name, args] of refused) {
    const result = await client
      .callTool({ name, arguments: args })
      .catch((error) => ({ isError: true, error }));
    assert.equal(result.isError, true, `${name} ${JSON.stringify(args)}`);
  }
  assert.equal(calls.length, 0);
  await client.close();
});
