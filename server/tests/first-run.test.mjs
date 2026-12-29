// REMINDERS_FIRST_RUN: the reminder comes first. A new person's reminder is
// kept instead of refused, and a card walks them through the one step left.
// Off, the server is exactly the one before it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FirstRunCard } from "../dist/firstRun/FirstRunCard.js";
import { FIRST_RUN_COPY } from "../dist/firstRun/FirstRunCopy.js";
import { readFirstRunPayload } from "../dist/firstRun/FirstRunPayload.js";
import { FirstRunRollout } from "../dist/firstRun/FirstRunRollout.js";
import {
  FIRST_RUN_INSTRUCTIONS,
  keptOnCard,
  keptWithMessage,
  keptZoneOnCard,
  keptZoneQuestion,
  messageToSend,
  noNumberYet,
} from "../dist/firstRun/FirstRunWords.js";
import { INSTRUCTIONS, REMINDERS } from "../dist/preset.js";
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
const PAGE = "<!doctype html><title>first run</title>";
const CARD = new FirstRunCard(PAGE);
const ON = FirstRunRollout.fromEnv(
  { REMINDERS_FIRST_RUN: "on", REMINDERS_FIRST_RUN_CARD_HOSTS: "ChatGPT" },
  () => CARD,
);

/** The reminder as the API keeps it for a person with no number yet. */
const KEPT = {
  ...REMINDER,
  id: "kept1",
  text: "Call mom",
  state: "held",
  due_local: "2026-12-07T09:00",
  due_utc: null,
  time_zone: null,
  in_seconds: null,
};
/** The same reminder as the card is handed it. */
const CARD_REMINDER = {
  id: "kept1",
  text: "Call mom",
  dueLocal: "2026-12-07T09:00",
};

/** The account of a new person, where the API keeps reminders. */
const NEW = { ...UNLINKED, held: null, link: null };
const NEW_WITH_KEPT = { ...NEW, held: { ...KEPT, time_passed: null } };
const NEW_LINK = {
  ...LINK,
  prefilled_text: "Send my reminders to this number (RM-7K4Q2X)",
  wa_link:
    "https://wa.me/17542879136?text=Send%20my%20reminders%20to%20this%20number%20%28RM-7K4Q2X%29",
};

let answers;
let calls;
let restore;

beforeEach(() => {
  ({ answers, calls, restore } = fakeApi());
});
afterEach(() => restore());

async function connect({ firstRun, app, scopes = BOTH } = {}) {
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "grant:test",
    scopes,
    ...(app ? { grant: { clientName: app } } : {}),
    ...(firstRun ? { firstRun } : {}),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "first-run-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const text = (result) => result.content.find((part) => part.type === "text");
const json = (result) => JSON.parse(text(result).text);
const image = (result) => result.content.find((part) => part.type === "image");
const call = (client, name, args = {}) =>
  client.callTool({ name, arguments: args });
const made = (method, path) =>
  calls.filter((one) => one.method === method && one.path === path);
const CALL_MOM = { text: "Call mom", due_local: "2026-12-07T09:00" };

/** A new person asks for a reminder: the API keeps it. */
function keeps(account = NEW_WITH_KEPT) {
  answers["POST /reminders"] = { status: 201, body: { reminder: KEPT } };
  answers["GET /reminders/account"] = { body: account };
  answers["POST /reminders/account/link"] = { body: NEW_LINK };
}

// ------------------------------------------------------------- switched off

test("off, the tools, their words and the instructions are the ones before", async () => {
  const [plain, off] = await Promise.all([
    connect(),
    connect({ firstRun: FirstRunRollout.off() }),
  ]);
  const [before, after] = await Promise.all([
    plain.listTools(),
    off.listTools(),
  ]);
  assert.deepEqual(after, before);
  assert.equal(before.tools.length, 7);
  assert.equal(off.getInstructions(), INSTRUCTIONS);
  assert.equal(FirstRunRollout.fromEnv({}).on, false);
  assert.equal(
    FirstRunRollout.fromEnv({ REMINDERS_FIRST_RUN: "off" }).on,
    false,
  );
});

test("off, a new person's reminder is refused and nothing asks the API to keep it", async () => {
  answers["POST /reminders"] = refusal(409, "not_linked");
  answers["GET /reminders/account"] = { body: UNLINKED };
  const client = await connect();
  const answer = json(await call(client, "reminders-create", CALL_MOM));
  assert.equal(answer.created, false);
  assert.equal(answer.reason, "not_linked");
  assert.equal("hold" in made("POST", "/reminders")[0].body, false);
});

// ------------------------------------------------------------ what is listed

test("on, three tools bring the card and two more are for the card alone", async () => {
  const client = await connect({ firstRun: ON });
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name),
    [
      "reminders-status",
      "reminders-connect",
      "reminders-set-time-zone",
      "reminders-create",
      "reminders-first-run-start",
      "reminders-first-run-watch",
      "reminders-list",
      "reminders-update",
      "reminders-cancel",
    ],
  );
  const named = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  for (const name of [
    "reminders-status",
    "reminders-connect",
    "reminders-create",
  ]) {
    assert.equal(named[name]._meta.ui.resourceUri, CARD.uri, name);
    assert.equal(named[name]._meta.ui.visibility, undefined, name);
  }
  for (const name of [
    "reminders-first-run-start",
    "reminders-first-run-watch",
  ]) {
    assert.deepEqual(named[name]._meta.ui.visibility, ["app"], name);
    assert.match(named[name].description, /card only/);
  }
  assert.equal(named["reminders-list"]._meta, undefined);
  assert.equal(
    named["reminders-first-run-watch"].annotations.readOnlyHint,
    true,
  );
  assert.equal(
    named["reminders-connect"].title,
    "Confirm your WhatsApp number",
  );
  assert.match(
    named["reminders-connect"].description,
    /does not connect to or read/,
  );
  assert.match(
    named["reminders-create"].description,
    /works for a new user too/,
  );
  assert.equal(client.getInstructions(), FIRST_RUN_INSTRUCTIONS);
  // The card's page is served at the address the tools name, and at the
  // address the page before it was published under: a host may still hold it.
  const earlier = "ui://reminders/first-run-8c6744db631e.html";
  const { resources } = await client.listResources();
  assert.deepEqual(
    resources.map((resource) => resource.uri),
    [CARD.uri, earlier],
  );
  for (const uri of [CARD.uri, earlier]) {
    const page = await client.readResource({ uri });
    assert.equal(page.contents[0].text, PAGE);
  }
  assert.match(CARD.uri, /^ui:\/\/reminders\/first-run-[0-9a-f]{12}\.html$/);
});

test("on, someone who may only look is offered the plain tools", async () => {
  const client = await connect({ firstRun: ON, scopes: ["reminders:read"] });
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name),
    ["reminders-status", "reminders-list"],
  );
  assert.equal(tools[0]._meta, undefined);
});

// ------------------------------------------------------------------ keeping

test("where the card is drawn, a kept reminder is on the card and nothing else is asked", async () => {
  keeps();
  const client = await connect({ firstRun: ON, app: "ChatGPT" });
  const result = await call(client, "reminders-create", CALL_MOM);
  assert.equal(made("POST", "/reminders")[0].body.hold, true);
  const answer = json(result);
  assert.deepEqual(
    {
      created: answer.created,
      kept: answer.kept,
      id: answer.id,
      on_card: answer.on_card,
    },
    { created: false, kept: true, id: "kept1", on_card: true },
  );
  assert.equal(answer.next_step, keptOnCard(CARD_REMINDER));
  assert.match(
    answer.next_step,
    /"Call mom", on Monday 7 December 2026 at 9:00 am/,
  );
  // The card's button writes the message: none is written here.
  assert.equal(made("POST", "/reminders/account/link").length, 0);
  assert.equal(answer.wa_link, undefined);
  assert.equal(image(result), undefined);
  assert.deepEqual(readFirstRunPayload(result), {
    v: 1,
    step: "send",
    locale: "en",
    zoneConfirmed: false,
    reminder: CARD_REMINDER,
  });
});

test("where no card is drawn, the message to send comes with the kept reminder", async () => {
  keeps();
  const client = await connect({ firstRun: ON, app: "Claude" });
  const result = await call(client, "reminders-create", CALL_MOM);
  const answer = json(result);
  assert.equal(answer.kept, true);
  assert.equal(answer.on_card, false);
  assert.equal(answer.wa_link, NEW_LINK.wa_link);
  assert.equal(answer.valid_for_seconds, 900);
  assert.equal(
    answer.next_step,
    keptWithMessage(CARD_REMINDER, "15 minutes", "en"),
  );
  assert.match(answer.next_step, /tap "Yes, remind me here" in the reply/);
  assert.equal(image(result).mimeType, "image/png");
  // An app that draws the card after all finds the same step on it.
  const payload = readFirstRunPayload(result);
  assert.equal(payload.step, "waiting");
  assert.equal(payload.link.url, NEW_LINK.wa_link);
  assert.match(payload.link.svg, /^<svg/);
  assert.equal(payload.link.secondsLeft, 900);
});

test("a person whose number is known and who only owes the zone is asked for it", async () => {
  const account = {
    ...ACCOUNT,
    time_zone: null,
    time_zone_confirmed: false,
    suggested_time_zone: "America/Bogota",
    can_create: false,
    blocked_reason: "time_zone_unconfirmed",
    held: { ...KEPT, time_passed: null },
    link: null,
  };
  keeps(account);
  const onCard = await call(
    await connect({ firstRun: ON, app: "chatgpt" }),
    "reminders-create",
    CALL_MOM,
  );
  assert.equal(json(onCard).next_step, keptZoneOnCard(CARD_REMINDER));
  assert.equal(readFirstRunPayload(onCard).step, "zone");
  assert.equal(readFirstRunPayload(onCard).zone, "America/Bogota");
  assert.equal(readFirstRunPayload(onCard).last4, "4756");
  const inWords = json(
    await call(await connect({ firstRun: ON }), "reminders-create", CALL_MOM),
  );
  assert.equal(inWords.next_step, keptZoneQuestion(CARD_REMINDER, account));
  assert.match(inWords.next_step, /I have you in Bogota \(UTC−5\)/);
  assert.equal(made("POST", "/reminders/account/link").length, 0);
});

test("a person who is ready gets the reminder set, as before", async () => {
  answers["POST /reminders"] = { status: 201, body: { reminder: REMINDER } };
  const client = await connect({ firstRun: ON, app: "ChatGPT" });
  const result = await call(client, "reminders-create", {
    text: REMINDER.text,
    due_local: REMINDER.due_local,
  });
  assert.equal(json(result).created, true);
  assert.equal(json(result).kept, undefined);
  assert.match(json(result).next_step, /^Set\. I will remind you on WhatsApp/);
});

test("an API that keeps nothing still refuses, and the answer says what to do", async () => {
  answers["POST /reminders"] = refusal(409, "not_linked");
  answers["GET /reminders/account"] = { body: UNLINKED };
  const client = await connect({ firstRun: ON, app: "ChatGPT" });
  const answer = json(await call(client, "reminders-create", CALL_MOM));
  assert.equal(answer.created, false);
  assert.equal(answer.reason, "not_linked");
  assert.ok(answer.next_step.length > 20);
});

test("a kept reminder asked for again is the same one, not a second", async () => {
  keeps();
  const client = await connect({ firstRun: ON, app: "ChatGPT" });
  await call(client, "reminders-create", CALL_MOM);
  await call(client, "reminders-create", CALL_MOM);
  const posts = made("POST", "/reminders");
  assert.equal(posts.length, 2);
  assert.equal(posts[0].idempotencyKey, posts[1].idempotencyKey);
});

// ------------------------------------------------------------------- status

test("the status says what is kept and brings the card", async () => {
  answers["GET /reminders/account"] = { body: NEW_WITH_KEPT };
  const result = await call(
    await connect({ firstRun: ON, app: "ChatGPT" }),
    "reminders-status",
  );
  const answer = json(result);
  assert.deepEqual(answer.kept, {
    id: "kept1",
    text: "Call mom",
    due_local: "2026-12-07T09:00",
  });
  assert.equal(answer.on_card, true);
  assert.equal(
    answer.next_step,
    noNumberYet(CARD_REMINDER, undefined, "en", true),
  );
  assert.equal(readFirstRunPayload(result).step, "send");

  answers["GET /reminders/account"] = {
    body: { ...NEW, link: { state: "messaged", seconds_left: 300 } },
  };
  const waiting = await call(
    await connect({ firstRun: ON }),
    "reminders-status",
  );
  assert.match(
    json(waiting).next_step,
    /Your message arrived\. One tap is left/,
  );
  assert.deepEqual(readFirstRunPayload(waiting).link, { secondsLeft: 300 });
  assert.equal(readFirstRunPayload(waiting).step, "one_tap");

  answers["GET /reminders/account"] = {
    body: { ...ACCOUNT, held: null, link: null },
  };
  const ready = await call(await connect({ firstRun: ON }), "reminders-status");
  assert.equal(json(ready).next_step, undefined);
  assert.equal(readFirstRunPayload(ready).step, "ready");
});

test("asking for the message by itself is worded as what it is", async () => {
  answers["GET /reminders/account"] = { body: NEW };
  answers["POST /reminders/account/link"] = { body: NEW_LINK };
  const onCard = await call(
    await connect({ firstRun: ON, app: "ChatGPT" }),
    "reminders-connect",
    { language: "es" },
  );
  assert.equal(json(onCard).on_card, true);
  assert.equal(
    json(onCard).next_step,
    messageToSend("issued", "15 minutes", "es", true),
  );
  assert.match(json(onCard).next_step, /tap "Sí, a este número"/);
  assert.equal(image(onCard), undefined);
  assert.equal(readFirstRunPayload(onCard).step, "waiting");
  assert.equal(made("POST", "/reminders/account/link")[0].body.locale, "es");

  const inWords = await call(
    await connect({ firstRun: ON }),
    "reminders-connect",
  );
  assert.equal(
    json(inWords).next_step,
    messageToSend("issued", "15 minutes", "en", false),
  );
  assert.equal(image(inWords).mimeType, "image/png");
});

// ----------------------------------------------------------- the card's tools

test("the press saves the zone the card showed, then writes the message", async () => {
  answers["GET /reminders/account"] = { body: NEW_WITH_KEPT };
  answers["PUT /reminders/account/time-zone"] = {
    body: {
      time_zone: "America/Sao_Paulo",
      time_zone_confirmed: true,
      held_set: null,
    },
  };
  answers["POST /reminders/account/link"] = { body: NEW_LINK };
  const client = await connect({ firstRun: ON, app: "ChatGPT" });
  const result = await call(client, "reminders-first-run-start", {
    time_zone: "America/Sao_Paulo",
    language: "pt",
  });
  assert.deepEqual(made("PUT", "/reminders/account/time-zone")[0].body, {
    time_zone: "America/Sao_Paulo",
    confirmed_by_user: true,
  });
  assert.equal(made("POST", "/reminders/account/link")[0].body.locale, "pt");
  // The zone is saved before the message is written.
  const order = calls.map((one) => `${one.method} ${one.path}`);
  assert.ok(
    order.indexOf("PUT /reminders/account/time-zone") <
      order.indexOf("POST /reminders/account/link"),
  );
  const payload = readFirstRunPayload(result);
  assert.equal(payload.step, "waiting");
  assert.equal(payload.link.url, NEW_LINK.wa_link);
  assert.match(payload.link.svg, /^<svg/);
  assert.deepEqual(payload.reminder, CARD_REMINDER);
});

test("the press does not save a zone that is already the person's", async () => {
  answers["GET /reminders/account"] = {
    body: {
      ...NEW_WITH_KEPT,
      time_zone: "America/Bogota",
      time_zone_confirmed: true,
    },
  };
  answers["POST /reminders/account/link"] = {
    body: { ...NEW_LINK, state: "messaged" },
  };
  const result = await call(
    await connect({ firstRun: ON }),
    "reminders-first-run-start",
    { time_zone: "America/Bogota" },
  );
  assert.equal(made("PUT", "/reminders/account/time-zone").length, 0);
  assert.equal(readFirstRunPayload(result).step, "one_tap");
});

test("for a person whose number is known, the press on the zone sets the reminder", async () => {
  const owing = {
    ...ACCOUNT,
    time_zone: null,
    time_zone_confirmed: false,
    held: { ...KEPT, time_passed: null },
    link: null,
  };
  let read = 0;
  answers["GET /reminders/account"] = () => ({
    body: read++ === 0 ? owing : { ...ACCOUNT, held: null, link: null },
  });
  const set = { ...KEPT, state: "scheduled", time_zone: "America/Bogota" };
  answers["PUT /reminders/account/time-zone"] = { body: { held_set: set } };
  const client = await connect({ firstRun: ON });
  const result = await call(client, "reminders-first-run-start", {
    time_zone: "America/Bogota",
  });
  assert.equal(made("POST", "/reminders/account/link").length, 0);
  const payload = readFirstRunPayload(result);
  assert.equal(payload.step, "set");
  assert.deepEqual(payload.reminder, CARD_REMINDER);
  assert.equal(payload.last4, "4756");

  // Its time had gone by: nothing was set, and the card says so.
  read = 0;
  answers["PUT /reminders/account/time-zone"] = { body: { held_set: null } };
  const late = await call(client, "reminders-first-run-start", {
    time_zone: "America/Bogota",
  });
  assert.equal(readFirstRunPayload(late).step, "passed");
});

test("the card's look reads the account once, and says what became of its reminder", async () => {
  const client = await connect({ firstRun: ON });
  const look = (args = { reminder_id: "kept1" }) =>
    call(client, "reminders-first-run-watch", args).then(readFirstRunPayload);

  answers["GET /reminders/account"] = {
    body: { ...NEW_WITH_KEPT, link: { state: "issued", seconds_left: 620 } },
  };
  const waiting = await look();
  assert.equal(waiting.step, "waiting");
  // A look never hands out the message: only the press does.
  assert.deepEqual(waiting.link, { secondsLeft: 620 });
  assert.equal(calls.length, 1);

  // The yes was tapped: the reminder is among those that are set.
  answers["GET /reminders/account"] = {
    body: { ...ACCOUNT, held: null, link: null },
  };
  answers["GET /reminders"] = (one) => ({
    body: {
      reminders:
        one.query.show === "upcoming"
          ? [
              {
                ...REMINDER,
                id: "kept1",
                text: "Call mom",
                due_local: "2026-12-07T09:00",
              },
            ]
          : [],
    },
  });
  const set = await look();
  assert.equal(set.step, "set");
  assert.deepEqual(set.reminder, CARD_REMINDER);
  assert.equal(set.last4, "4756");

  // Its time went by before the yes: it was dropped.
  answers["GET /reminders"] = (one) => ({
    body: {
      reminders:
        one.query.show === "recent" ? [{ ...KEPT, state: "cancelled" }] : [],
    },
  });
  assert.equal((await look()).step, "passed");

  // A card opened long after: there is nothing left to say about it.
  answers["GET /reminders"] = { body: { reminders: [] } };
  assert.equal((await look()).step, "ready");
  // With no reminder to ask about, the account alone answers.
  calls.length = 0;
  assert.equal((await look({})).step, "ready");
  assert.equal(calls.length, 1);
});

test("confirming the zone in words sets a kept reminder and reads it back", async () => {
  answers["PUT /reminders/account/time-zone"] = {
    body: {
      time_zone: "America/Bogota",
      time_zone_confirmed: true,
      local_time_now: "2026-12-06T15:42",
      utc_offset: "-05:00",
      reminders_moved: 0,
      held_set: { ...REMINDER, id: "kept1" },
    },
  };
  const answer = json(
    await call(await connect({ firstRun: ON }), "reminders-set-time-zone", {
      time_zone: "America/Bogota",
      confirmed_by_user: true,
    }),
  );
  assert.equal(answer.reminder.id, "kept1");
  assert.match(answer.next_step, /^Set\. I will remind you on WhatsApp/);
});

test("confirming the zone in words says when the kept reminder's time had gone by", async () => {
  answers["PUT /reminders/account/time-zone"] = {
    body: {
      time_zone: "America/Bogota",
      time_zone_confirmed: true,
      local_time_now: "2026-12-08T15:42",
      utc_offset: "-05:00",
      reminders_moved: 0,
      held_set: null,
      held_passed: KEPT,
    },
  };
  const answer = json(
    await call(await connect({ firstRun: ON }), "reminders-set-time-zone", {
      time_zone: "America/Bogota",
      confirmed_by_user: true,
    }),
  );
  assert.equal(answer.reminder, undefined);
  assert.deepEqual(answer.not_set, {
    id: "kept1",
    text: "Call mom",
    due_local: "2026-12-07T09:00",
  });
  assert.match(
    answer.next_step,
    /Your reminder "Call mom" was for a time that has gone by, so it was not set\. Tell me a new time for it\.$/,
  );
});

// -------------------------------------------------------------------- words

/** Every string in a nest of copy. */
function strings(value) {
  if (typeof value === "string") return [value];
  return Object.values(value ?? {}).flatMap(strings);
}

test("no word a person reads says connect, pair or code", () => {
  const account = {
    suggested_time_zone: "America/Bogota",
    utc_offset: "-05:00",
    local_time_now: "2026-12-06T15:42",
  };
  const said = [
    ...["en", "es", "pt"].flatMap((locale) => {
      const { told, ...shown } = FIRST_RUN_COPY[locale];
      return strings(shown);
    }),
    keptOnCard(CARD_REMINDER),
    keptZoneOnCard(CARD_REMINDER),
    keptZoneQuestion(CARD_REMINDER, account),
    keptZoneQuestion(CARD_REMINDER, {}),
    keptWithMessage(CARD_REMINDER, "15 minutes", "en"),
    ...[undefined, "issued", "messaged"].flatMap((moment) =>
      [true, false].flatMap((onCard) => [
        noNumberYet(CARD_REMINDER, moment, "en", onCard),
        noNumberYet(undefined, moment, "pt", onCard),
      ]),
    ),
    ...["issued", "messaged"].flatMap((moment) =>
      [true, false].map((onCard) =>
        messageToSend(moment, "15 minutes", "es", onCard),
      ),
    ),
  ];
  assert.ok(said.length > 150);
  for (const line of said) {
    assert.doesNotMatch(
      line,
      /connect|conect|pair|vincul|\bcode\b|código|\bqr\b|link your|link a /i,
      line,
    );
  }
});

test("the card speaks the three languages with the same lines", () => {
  const shape = (value) =>
    typeof value === "string"
      ? "text"
      : Object.fromEntries(
          Object.entries(value).map(([key, inner]) => [key, shape(inner)]),
        );
  assert.deepEqual(shape(FIRST_RUN_COPY.es), shape(FIRST_RUN_COPY.en));
  assert.deepEqual(shape(FIRST_RUN_COPY.pt), shape(FIRST_RUN_COPY.en));
  // The yes button is the one WhatsApp shows, and WhatsApp takes 20 characters.
  assert.equal(FIRST_RUN_COPY.en.oneTap.yes, "Yes, remind me here");
  for (const locale of ["en", "es", "pt"]) {
    assert.ok(FIRST_RUN_COPY[locale].oneTap.yes.length <= 20);
  }
});

test("the instructions describe and give no orders about wording", () => {
  assert.doesNotMatch(
    FIRST_RUN_INSTRUCTIONS,
    /\b(you must|never say|do not say)\b/i,
  );
  assert.match(FIRST_RUN_INSTRUCTIONS, /keeps the reminder/);
  assert.match(FIRST_RUN_INSTRUCTIONS, /nothing connects to their WhatsApp/);
});
