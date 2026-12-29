// What the plan cards tell the operator channel: which view an answer
// carried, every button a person pressed, and "on again" once. The card's
// quiet looks are not posted, and a reminder's text never is.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { SlackUsageNotices } from "@calypsohq/elephant-mcp-server/kit";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FirstRunCard } from "../dist/firstRun/FirstRunCard.js";
import { FirstRunRollout } from "../dist/firstRun/FirstRunRollout.js";
import { ListCard } from "../dist/listCard/ListCard.js";
import { ListCardRollout } from "../dist/listCard/ListCardRollout.js";
import {
  meterShown,
  planNews,
  planRead,
  planSaid,
  planShown,
} from "../dist/notices/PlanOutcome.js";
import { summarizeRemindersArgs } from "../dist/notices/RemindersUsageSummary.js";
import {
  OUTCOME,
  outcomeOf,
  ToolOutcomes,
} from "../dist/notices/ToolOutcomes.js";
import { planPayload } from "../dist/planCard/PlanAnswer.js";
import { PlanCardRollout } from "../dist/planCard/PlanCardRollout.js";
import { PLAN_PRESSES } from "../dist/planCard/PlanPayload.js";
import { REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import {
  ACCOUNT,
  API_BASE,
  fakeApi,
  KEY,
  REMINDER,
  refusal,
} from "./fakeApi.mjs";

const NOW = Date.UTC(2026, 11, 6, 20, 42);
const LIST = new ListCard("<!doctype html><title>list</title>");
const FIRST_RUN = new FirstRunCard("<!doctype html><title>first run</title>");
const BEFORE = {
  firstRun: FirstRunRollout.fromEnv(
    { REMINDERS_FIRST_RUN: "on" },
    () => FIRST_RUN,
  ),
  listCard: ListCardRollout.fromEnv({ REMINDERS_LIST_CARD: "on" }, () => LIST),
};
const ALL = {
  ...BEFORE,
  planCards: PlanCardRollout.fromEnv(
    { REMINDERS_PLAN_CARDS: "on" },
    () => LIST,
  ),
};
const SERVER = {
  version: "0.6.0",
  publicBaseUrl: "https://reminders-mcp.calypso.so",
  product: { label: "Remind Me", emoji: "⏰" },
};
const PLANS = [
  { name: "daily", title: "Daily", monthly: 100, price_usd: 7.99 },
  { name: "hourly", title: "Hourly", monthly: 500, price_usd: 37.99 },
];
const account = (extra = {}, more = {}) => ({
  ...ACCOUNT,
  usage: {
    month: "2026-12",
    created: 6,
    included: 10,
    plan: "free",
    upgrade_url: "https://reminders.calypso.so/project/billing",
    resets_at: "2027-01-01T00:00:00Z",
    per_month: 45,
    repeats: 2,
    repeat_sends: 38,
    fits: "daily",
    plans: PLANS,
    ...extra,
  },
  ...more,
});
const AT_THE_LIMIT = { can_create: false, blocked_reason: "monthly_limit" };
const HEALTHY = account();
const HOLD = account({ created: 10 }, AT_THE_LIMIT);
const MOVED = account({ plan: "daily", created: 11, included: 100 });
const SECRET = "Call the clinic about the results";

let answers;
let restore;
beforeEach(() => {
  ({ answers, restore } = fakeApi());
  answers["GET /reminders/account"] = { body: HEALTHY };
  answers["GET /reminders"] = {
    body: { show: "upcoming", pending_count: 1, reminders: [REMINDER] },
  };
});
afterEach(() => restore());

/** A server that posts to `posts`, and a client on it. */
async function connect(posts, rollouts = ALL) {
  const notices = new SlackUsageNotices(
    "https://hooks.slack.test/T/B/x",
    SERVER,
    {
      post: async (_url, message) => posts.push(message),
      summarize: summarizeRemindersArgs,
    },
  );
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "grant:g1",
    scopes: ["reminders:read", "reminders:write"],
    grant: { gid: "g1", team: "team-abc", cid: "client-xyz", sub: "u1" },
    notices,
    ...rollouts,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "plan-notice-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}
const call = (client, name, args = {}) =>
  client.callTool({ name, arguments: args });
/** Lets the fire-and-forget posts land. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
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
const planCard = (message) => fieldsOf(message)["Plan card"];

// ----------------------------------------------------------------- the words

test("each thing the plan cards can tell the channel is said in a few fixed words", () => {
  assert.equal(
    planSaid(meterShown({ used: 6, allowed: 10 })),
    "6 of 10 reminders",
  );
  assert.equal(
    planSaid(meterShown({ used: 8, allowed: 10 })),
    "⚠️ Running low · 8 of 10 reminders · 2 left",
  );
  assert.equal(
    planSaid(planShown(planPayload(HOLD, NOW))),
    "⚠️ On hold at the limit · free · 10 of 10 reminders · 2 repeats waiting",
  );
  assert.equal(
    planSaid(
      planShown(
        planPayload(HOLD, NOW, { text: SECRET, dueLocal: "2026-12-30T09:00" }),
      ),
    ),
    "⚠️ On hold at the limit · free · 10 of 10 reminders · 2 repeats waiting · the reminder asked for is kept on the card",
  );
  assert.equal(
    planSaid(planShown(planPayload(HEALTHY, NOW))),
    "Which plan fits · free · 6 of 10 reminders · about 45 a month · fits Daily",
  );
  assert.equal(
    planSaid(planShown(planPayload(MOVED, NOW))),
    "Which plan fits · Daily · 11 of 100 reminders · about 45 a month · fits Daily",
  );
  const hold = planPayload(HOLD, NOW);
  assert.equal(
    planSaid(planRead(hold, { was: "hold", pressed: "continue" })),
    '👆 Pressed "Continue in Calypso" · from the on hold view · on free · Daily put forward',
  );
  assert.equal(
    planSaid(
      planRead(planPayload(MOVED, NOW), { was: "again", pressed: "set_it" }),
    ),
    '👆 Pressed "Set it now" · from the on again view · on Daily · Hourly put forward',
  );
  assert.equal(
    planSaid(planRead(undefined, { pressed: "which_plan", was: "list" })),
    '👆 Pressed "Which plan fits me?" · from the running low note',
  );
  assert.equal(
    planSaid(planRead(planPayload(MOVED, NOW), { was: "hold" })),
    "✅ On again · now on Daily · seen by the card",
  );
  assert.equal(
    planSaid(planRead(hold, { was: "hold" })),
    "Card read · on hold",
  );
  assert.equal(
    planSaid(planRead(planPayload(MOVED, NOW), {})),
    "Card read · room",
  );
  // Every button the card has is named in words of its own.
  const named = PLAN_PRESSES.map((press) =>
    planSaid(planRead(hold, { pressed: press })),
  );
  assert.equal(new Set(named).size, PLAN_PRESSES.length);
  for (const line of named) assert.doesNotMatch(line, /undefined/);
});

test("the card's own look is news only when there is room again; a press always is", () => {
  const hold = planPayload(HOLD, NOW);
  const room = planPayload(MOVED, NOW);
  assert.equal(planNews(planRead(hold, { was: "hold" })), false);
  assert.equal(planNews(planRead(room, { was: "hold" })), true);
  // Said once: the next look comes from the "on again" view.
  assert.equal(planNews(planRead(room, { was: "again" })), false);
  // A card opened again later says nothing of what it showed.
  assert.equal(planNews(planRead(room, {})), false);
  assert.equal(planNews(planRead(room, { was: "fit" })), false);
  assert.equal(
    planNews(planRead(hold, { was: "hold", pressed: "compare" })),
    true,
  );
  assert.equal(planNews(planShown(hold)), true);
  // A call that recorded nothing is always reported, as before.
  assert.equal(planNews(null), true);
});

test("an outcome travels beside the caller's own inputs, and never breaks a call", () => {
  const outcomes = new ToolOutcomes();
  const args = { show: "upcoming" };
  assert.equal(outcomes.attach(args), args);
  assert.equal(outcomeOf(args), null);
  outcomes.record(args, meterShown({ used: 6, allowed: 10 }));
  const attached = outcomes.attach(args);
  assert.deepEqual(
    { ...attached },
    { show: "upcoming", [OUTCOME]: outcomeOf(attached) },
  );
  assert.equal(outcomeOf(attached).kind, "plan_shown");
  // Another call with the same inputs is another call.
  assert.equal(outcomeOf(outcomes.attach({ show: "upcoming" })), null);
  for (const odd of [undefined, null, "text", 3]) {
    outcomes.record(odd, meterShown({ used: 6, allowed: 10 }));
    assert.equal(outcomes.attach(odd), odd);
  }
  assert.deepEqual(summarizeRemindersArgs("reminders-list", attached), {
    headline: "6 of 10 reminders",
    fields: [
      { label: "Plan card", value: "6 of 10 reminders" },
      { label: "Show", value: "upcoming" },
    ],
  });
});

// ------------------------------------------------------------------ the posts

test("a list that carries the month's reminders says how they stand", async () => {
  const posts = [];
  const client = await connect(posts);
  await call(client, "reminders-list", { show: "upcoming" });
  answers["GET /reminders/account"] = { body: account({ created: 9 }) };
  await call(client, "reminders-list");
  await settled();
  assert.deepEqual(posts.map(planCard), [
    "6 of 10 reminders",
    "⚠️ Running low · 9 of 10 reminders · 1 left",
  ]);
  assert.equal(fieldsOf(posts[0]).Show, "upcoming");
});

test("without the switch, or for an account with no plan, every post is as it was", async () => {
  const [off, on] = [[], []];
  const before = await connect(off, BEFORE);
  const client = await connect(on);
  answers["GET /reminders/account"] = { body: ACCOUNT };
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  for (const one of [before, client]) {
    await call(one, "reminders-list", { show: "recent" });
    await call(one, "reminders-create", {
      text: SECRET,
      due_local: "2026-12-30T09:00",
    });
    await call(one, "reminders-status");
  }
  await settled();
  assert.equal(off.length, 3);
  // The same fields, but for how long each call took.
  const timeless = (post) => ({
    ...fieldsOf(post),
    Outcome: fieldsOf(post).Outcome.replace(/ · \d+ ms$/, ""),
  });
  assert.deepEqual(on.map(timeless), off.map(timeless));
  for (const post of on) assert.equal(planCard(post), undefined);
});

test("the limit, and a question about the plan, are told with the plan and never with the reminder", async () => {
  const posts = [];
  const client = await connect(posts);
  answers["GET /reminders/account"] = { body: HOLD };
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  await call(client, "reminders-create", {
    text: SECRET,
    due_local: "2026-12-30T09:00",
  });
  await call(client, "reminders-list");
  await call(client, "reminders-usage");
  await settled();
  assert.deepEqual(posts.map(planCard), [
    "⚠️ On hold at the limit · free · 10 of 10 reminders · 2 repeats waiting · the reminder asked for is kept on the card",
    "⚠️ On hold at the limit · free · 10 of 10 reminders · 2 repeats waiting",
    "⚠️ On hold at the limit · free · 10 of 10 reminders · 2 repeats waiting",
  ]);
  // The create's own inputs are posted as they always were: a length, a time.
  assert.equal(fieldsOf(posts[0]).Text, `${SECRET.length} characters`);
  const said = JSON.stringify(posts);
  assert.equal(said.includes(SECRET), false);
  assert.equal(said.includes(ACCOUNT.phone_last4), false);
});

test("a press on the card is posted, with the view it came from and the plan put forward", async () => {
  const posts = [];
  const client = await connect(posts);
  answers["GET /reminders/account"] = { body: HOLD };
  for (const pressed of ["continue", "compare", "choose"]) {
    await call(client, "reminders-usage-watch", { was: "hold", pressed });
  }
  await call(client, "reminders-usage-watch", {
    was: "list",
    pressed: "which_plan",
  });
  answers["GET /reminders/account"] = { body: MOVED };
  await call(client, "reminders-usage-watch", {
    was: "again",
    pressed: "set_it",
  });
  await call(client, "reminders-usage-watch", {
    was: "again",
    pressed: "see_reminders",
  });
  await settled();
  assert.deepEqual(posts.map(planCard), [
    '👆 Pressed "Continue in Calypso" · from the on hold view · on free · Daily put forward',
    '👆 Pressed "Compare all plans" · from the on hold view · on free · Daily put forward',
    '👆 Pressed "Choose a plan" · from the on hold view · on free · Daily put forward',
    '👆 Pressed "Which plan fits me?" · from the running low note · on free · Daily put forward',
    '👆 Pressed "Set it now" · from the on again view · on Daily · Hourly put forward',
    '👆 Pressed "See my reminders" · from the on again view · on Daily · Hourly put forward',
  ]);
});

test("the card's looks while on hold are not posted; room found again is, once; a failed look is", async () => {
  const posts = [];
  const client = await connect(posts);
  answers["GET /reminders/account"] = { body: HOLD };
  for (let look = 0; look < 4; look += 1) {
    await call(client, "reminders-usage-watch", { was: "hold" });
  }
  // Opened again later, with nothing said of what it showed.
  await call(client, "reminders-usage-watch");
  await settled();
  assert.deepEqual(posts, []);
  answers["GET /reminders/account"] = { body: MOVED };
  await call(client, "reminders-usage-watch", { was: "hold" });
  await call(client, "reminders-usage-watch", { was: "again" });
  await settled();
  assert.deepEqual(posts.map(planCard), [
    "✅ On again · now on Daily · seen by the card",
  ]);
  answers["GET /reminders/account"] = refusal(503, "service_unavailable");
  const failed = await call(client, "reminders-usage-watch", { was: "hold" });
  await settled();
  assert.equal(failed.isError, true);
  assert.equal(posts.length, 2);
  assert.match(fieldsOf(posts[1]).Outcome, /^error/);
});
