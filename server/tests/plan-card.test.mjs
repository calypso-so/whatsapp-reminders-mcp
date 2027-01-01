// REMINDERS_PLAN_CARDS: the cards show how the month's reminders and the
// plan stand. A line on the list card, "On hold" where a reminder is asked
// for with none left, which plan fits, and "On again". Off, the server is
// exactly the one before it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { FirstRunCard } from "../dist/firstRun/FirstRunCard.js";
import { FirstRunRollout } from "../dist/firstRun/FirstRunRollout.js";
import { ListCard } from "../dist/listCard/ListCard.js";
import { ListCardRollout } from "../dist/listCard/ListCardRollout.js";
import { listFace } from "../dist/listCard/ListFace.js";
import { LIST_KEY, readListPayload } from "../dist/listCard/ListPayload.js";
import { CardNumbers } from "../dist/planCard/CardNumbers.js";
import {
  chooserLink,
  planPayload,
  planSummary,
  usageMeter,
} from "../dist/planCard/PlanAnswer.js";
import { PlanCardRollout } from "../dist/planCard/PlanCardRollout.js";
import { PLAN_COPY } from "../dist/planCard/PlanCopy.js";
import { meterFace, planFace } from "../dist/planCard/PlanFace.js";
import {
  PLAN_KEY,
  PLAN_PRESSES,
  PLAN_SHOWING,
  readPlanPayload,
  readUsageMeter,
} from "../dist/planCard/PlanPayload.js";
import {
  meterShare,
  nextPlanStep,
  planMark,
  planToOffer,
  remindersLeft,
  runningLow,
  STALE_AFTER_MS,
  shouldWatch,
  staleHold,
  WATCH_FOR_MS,
} from "../dist/planCard/PlanRules.js";
import { INSTRUCTIONS, REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import {
  ACCOUNT,
  API_BASE,
  fakeApi,
  KEY,
  REMINDER,
  refusal,
} from "./fakeApi.mjs";

const LIST_PAGE = "<!doctype html><title>list</title>";
const FIRST_RUN_PAGE = "<!doctype html><title>first run</title>";
const LIST = new ListCard(LIST_PAGE);
const FIRST_RUN = new FirstRunCard(FIRST_RUN_PAGE);
const HOSTS = { REMINDERS_LIST_CARD_HOSTS: "ChatGPT" };
const LIST_ON = ListCardRollout.fromEnv(
  { REMINDERS_LIST_CARD: "on", ...HOSTS },
  () => LIST,
);
const FIRST_RUN_ON = FirstRunRollout.fromEnv(
  { REMINDERS_FIRST_RUN: "on", REMINDERS_FIRST_RUN_CARD_HOSTS: "ChatGPT" },
  () => FIRST_RUN,
);
const PLAN_ON = PlanCardRollout.fromEnv(
  { REMINDERS_PLAN_CARDS: "on", ...HOSTS },
  () => LIST,
);
/** Everything on, as the hosted server runs it. */
const ALL = { firstRun: FIRST_RUN_ON, listCard: LIST_ON, planCards: PLAN_ON };

// 2026-12-06 20:42 UTC: 15:42 in Bogota.
const NOW = Date.UTC(2026, 11, 6, 20, 42);
const NEW_YEAR = Date.UTC(2027, 0, 1);
const UPGRADE = "https://reminders.calypso.so/project/billing";
/** The same page, asked to open on its plan chooser: what is handed on. */
const CHOOSER = `${UPGRADE}?manage=plans`;
const API_PLANS = [
  { name: "daily", title: "Daily", monthly: 100, price_usd: 7.99 },
  { name: "hourly", title: "Hourly", monthly: 500, price_usd: 37.99 },
  { name: "nonstop", title: "Nonstop", monthly: 1500, price_usd: 97.99 },
];
const PLANS = API_PLANS.map(({ price_usd, ...plan }) => ({
  ...plan,
  priceUsd: price_usd,
}));

/** The account's `usage` as the API answers it for a team on the reminders line. */
const usage = (extra = {}) => ({
  month: "2026-12",
  created: 6,
  included: 10,
  plan: "free",
  upgrade_url: UPGRADE,
  resets_at: "2027-01-01T00:00:00Z",
  per_month: 45,
  repeats: 2,
  repeat_sends: 38,
  fits: "daily",
  plans: API_PLANS,
  ...extra,
});
const account = (extra = {}, more = {}) => ({
  ...ACCOUNT,
  usage: usage(extra),
  ...more,
});
const AT_THE_LIMIT = { can_create: false, blocked_reason: "monthly_limit" };
const HEALTHY = account();
const LOW = account({ created: 8 });
const HOLD = account({ created: 10 }, AT_THE_LIMIT);
const HOLD_PAID = account(
  {
    plan: "daily",
    created: 100,
    included: 100,
    per_month: 240,
    repeats: 8,
    repeat_sends: 232,
    fits: "hourly",
  },
  AT_THE_LIMIT,
);
const MOVED = account({ plan: "daily", created: 11, included: 100 });
const NOTHING_SET = account({
  created: 2,
  per_month: null,
  repeats: 0,
  repeat_sends: 0,
  fits: null,
});
const KEPT = { text: "Call mom", dueLocal: "2026-12-30T09:00" };
const KEPT_WEEKLY = { ...KEPT, every: "weekly", until: "2027-03-01" };

const payloadOf = (found, kept) => planPayload(found, NOW, kept);
const screen = (more = {}) => ({
  locale: "en",
  comparing: false,
  heldOn: null,
  kept: null,
  ...more,
});

let answers;
let calls;
let restore;
beforeEach(() => {
  ({ answers, calls, restore } = fakeApi());
  answers["GET /reminders/account"] = { body: HEALTHY };
  answers["GET /reminders"] = {
    body: {
      show: "upcoming",
      time_zone: "America/Bogota",
      local_time_now: "2026-12-06T15:42",
      pending_count: 1,
      reminders: [REMINDER],
    },
  };
});
afterEach(() => restore());

async function connect({ app, scopes, ...rollouts } = {}) {
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "grant:test",
    scopes: scopes ?? ["reminders:read", "reminders:write"],
    ...(app ? { grant: { clientName: app } } : {}),
    ...rollouts,
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "plan-card-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}
const json = (result) =>
  JSON.parse(result.content.find((part) => part.type === "text").text);
const call = (client, name, args = {}) =>
  client.callTool({ name, arguments: args });
const asked = (path) => calls.filter((one) => one.path === path).length;
/** Each read of the account so far: whether it asked for the month ahead. */
const accountReads = () =>
  calls
    .filter((one) => one.path === "/reminders/account")
    .map((one) => (one.query.plan === "1" ? "with the plan" : "plain"));
const CALL_MOM = { text: "Call mom", due_local: "2026-12-30T09:00" };

// ---------------------------------------------------------------- the meter

test("the meter is the month's reminders, only for an account on the reminders line", () => {
  assert.deepEqual(usageMeter(HEALTHY), { used: 6, allowed: 10 });
  assert.deepEqual(usageMeter(HOLD_PAID), { used: 100, allowed: 100 });
  // A team on another line has the count and no plan: nothing to show.
  assert.equal(usageMeter(ACCOUNT), undefined);
  assert.equal(usageMeter(account({ plan: null })), undefined);
  assert.equal(usageMeter({}), undefined);
  assert.equal(usageMeter(null), undefined);
});

test("the list's payload carries the meter, and a card reads it back; without one it is the payload it was", () => {
  const rows = [];
  const base = { v: 1, show: "upcoming", total: 0, rows };
  const read = (meter) =>
    readListPayload({ _meta: { [LIST_KEY]: { ...base, meter } } });
  assert.deepEqual(read({ used: 6, allowed: 10 }), {
    ...base,
    meter: { used: 6, allowed: 10 },
  });
  for (const not of [undefined, null, {}, { used: -1, allowed: 10 }, "6/10"]) {
    assert.deepEqual(read(not), base);
  }
  assert.equal(readUsageMeter({ used: 1.5, allowed: 10 }), null);
});

test("the meter says so once few are left, and not when none are", () => {
  const meter = (used) => ({ used, allowed: 10 });
  assert.equal(runningLow(meter(7)), false);
  assert.equal(runningLow(meter(8)), true);
  assert.equal(runningLow(meter(9)), true);
  // None left is the limit's own face, not a note.
  assert.equal(runningLow(meter(10)), false);
  assert.equal(remindersLeft(meter(12)), 0);
  assert.equal(meterShare(meter(12)), 1);
  assert.equal(meterShare({ used: 3, allowed: 0 }), 0);
});

test("on the list card the meter is one line, and a note with one button once few are left", () => {
  assert.deepEqual(meterFace({ used: 6, allowed: 10 }, "en"), {
    label: "Reminders this month",
    value: "6 of 10",
    share: 0.6,
    low: false,
  });
  assert.deepEqual(meterFace({ used: 8, allowed: 10 }, "en"), {
    label: "Reminders this month",
    value: "8 of 10",
    share: 0.8,
    low: true,
    note: "2 reminders left this month. A repeat counts each time it sends.",
    ask: {
      label: "Which plan fits me?",
      say: "Which Remind Me plan fits me?",
    },
  });
  assert.equal(
    meterFace({ used: 9, allowed: 10 }, "en").note,
    "1 reminder left this month. A repeat counts each time it sends.",
  );
  assert.equal(
    meterFace({ used: 1400, allowed: 1500 }, "es-MX").value,
    "1,400 de 1,500",
  );
  assert.match(
    meterFace({ used: 90, allowed: 100 }, "pt-BR").note,
    /^Restam 10 /,
  );
  // The list's own face carries it, and leaves it out when there is none.
  const list = { v: 1, show: "upcoming", total: 0, rows: [] };
  const withMeter = { ...list, meter: { used: 8, allowed: 10 } };
  assert.equal(
    listFace(withMeter, NOW, "en", undefined, false).meter.low,
    true,
  );
  assert.equal("meter" in listFace(list, NOW, "en", undefined, false), false);
});

// ------------------------------------------------------------- the payload

test("the plan faces are handed the standing as the API gave it, and read it back", () => {
  const payload = payloadOf(HOLD, KEPT_WEEKLY);
  assert.deepEqual(payload, {
    v: 1,
    serverNowMs: NOW,
    link: CHOOSER,
    onHold: true,
    planName: "free",
    planTitle: "",
    used: 10,
    allowed: 10,
    resetsAtMs: NEW_YEAR,
    perMonth: 45,
    repeats: 2,
    repeatSends: 38,
    fits: "daily",
    plans: PLANS,
    kept: KEPT_WEEKLY,
  });
  assert.deepEqual(
    readPlanPayload({ _meta: { [PLAN_KEY]: payload } }),
    payload,
  );
  // A paid plan carries its own name; nothing kept, nothing travels.
  const paid = payloadOf(HOLD_PAID);
  assert.equal(paid.planTitle, "Daily");
  assert.equal("kept" in paid, false);
  assert.deepEqual(readPlanPayload({ _meta: { [PLAN_KEY]: paid } }), paid);
  assert.equal(payloadOf(HEALTHY).onHold, false);
  assert.equal(payloadOf(NOTHING_SET).perMonth, null);
});

test("a result with no standing the card can trust shows nothing", () => {
  const good = payloadOf(HOLD, KEPT);
  const read = (changed) =>
    readPlanPayload({ _meta: { [PLAN_KEY]: { ...good, ...changed } } });
  assert.deepEqual(read({}), good);
  for (const bad of [
    { v: 2 },
    { link: "http://reminders.calypso.so/project/billing" },
    { link: "javascript:alert(1)" },
    { onHold: "yes" },
    { used: -1 },
    { resetsAtMs: 0 },
    { perMonth: "45" },
    { plans: "none" },
    { plans: [{ name: "daily", title: "Daily", monthly: 100 }] },
  ]) {
    assert.equal(read(bad), null, JSON.stringify(bad));
  }
  assert.equal(readPlanPayload({}), null);
  assert.equal(readPlanPayload(null), null);
  // A kept reminder that is not one is dropped, and the standing still read.
  for (const kept of [
    { text: "", dueLocal: "2026-12-30T09:00" },
    { text: "Call mom", dueLocal: "tomorrow" },
    "Call mom",
  ]) {
    assert.equal("kept" in read({ kept }), false);
  }
  // A last day means nothing without a repeat.
  assert.deepEqual(read({ kept: { ...KEPT, until: "2027-03-01" } }).kept, KEPT);
});

test("an account with no plan of the reminders line, or an API that says less, has no plan faces", () => {
  assert.equal(payloadOf(ACCOUNT), undefined);
  assert.equal(payloadOf(account({ plan: null })), undefined);
  // An API from before the plan's numbers: no day the count starts again.
  assert.equal(payloadOf(account({ resets_at: undefined })), undefined);
  assert.equal(payloadOf(account({ upgrade_url: null })), undefined);
  assert.equal(payloadOf({}), undefined);
  // What a failed read left empty is drawn as nothing set, not as an error.
  const bare = payloadOf(
    account({
      per_month: null,
      repeats: null,
      repeat_sends: null,
      fits: null,
      plans: [],
    }),
  );
  assert.deepEqual(
    [bare.perMonth, bare.repeats, bare.repeatSends, bare.fits, bare.plans],
    [null, 0, 0, null, []],
  );
});

test("the one line to say: on hold, standing, and the plan that fits", () => {
  assert.equal(
    planSummary(payloadOf(HOLD)),
    "New reminders are on hold: all 10 of this month's reminders are used. What is already set once still arrives. The count starts again by itself on 1 January 2027, or at once on a bigger plan. 2 repeats wait until then.",
  );
  assert.equal(
    planSummary(
      payloadOf(account({ created: 10, repeats: 1 }, AT_THE_LIMIT), KEPT),
    ),
    "Not set: all 10 of this month's reminders are used. What is already set once still arrives. The count starts again by itself on 1 January 2027, or at once on a bigger plan. 1 repeat waits until then.",
  );
  // On the largest plan there is nothing bigger to point at.
  assert.equal(
    planSummary(
      payloadOf(
        account(
          { plan: "nonstop", created: 1500, included: 1500, repeats: 0 },
          AT_THE_LIMIT,
        ),
      ),
    ),
    "New reminders are on hold: all 1500 of this month's reminders are used. What is already set once still arrives. The count starts again by itself on 1 January 2027.",
  );
  assert.equal(
    planSummary(payloadOf(HEALTHY)),
    "6 of 10 of this month's reminders are used. What is set now sends about 45 a month: Daily is the plan that fits.",
  );
  assert.equal(
    planSummary(payloadOf(MOVED)),
    "11 of 100 of this month's reminders are used. What is set now sends about 45 a month, and the plan covers it.",
  );
  assert.equal(
    planSummary(payloadOf(NOTHING_SET)),
    "2 of 10 of this month's reminders are used.",
  );
  // A smaller plan would do: that is said of no plan on offer.
  assert.equal(
    planSummary(
      payloadOf(account({ plan: "daily", included: 100, fits: "free" })),
    ),
    "6 of 100 of this month's reminders are used.",
  );
});

// ---------------------------------------------------------------- the rules

test("each plan is marked against what the person has set, and one is put forward", () => {
  const free = payloadOf(HOLD);
  assert.deepEqual(
    free.plans.map((plan) => planMark(plan, free)),
    ["fits", "none", "none"],
  );
  assert.equal(planToOffer(free).name, "daily");
  const daily = payloadOf(HOLD_PAID);
  assert.deepEqual(
    daily.plans.map((plan) => planMark(plan, daily)),
    ["yours", "fits", "none"],
  );
  assert.equal(planToOffer(daily).name, "hourly");
  // Too small is said of a number that is known.
  const busy = payloadOf(account({ per_month: 900, fits: "nonstop" }));
  assert.deepEqual(
    busy.plans.map((plan) => planMark(plan, busy)),
    ["small", "small", "fits"],
  );
  assert.equal(planToOffer(busy).name, "nonstop");
  const unknown = payloadOf(NOTHING_SET);
  assert.deepEqual(
    unknown.plans.map((plan) => planMark(plan, unknown)),
    ["none", "none", "none"],
  );
  // What fits is no step up: the next plan up is put forward.
  assert.equal(planToOffer(payloadOf(MOVED)).name, "hourly");
  assert.equal(planToOffer(unknown).name, "daily");
  const largest = payloadOf(account({ plan: "nonstop", included: 1500 }));
  assert.equal(planToOffer(largest), null);
});

test("reminders that were on hold and no longer are, are on again; asked fresh, it is the plan that fits", () => {
  const hold = payloadOf(HOLD);
  const room = payloadOf(MOVED);
  assert.equal(nextPlanStep(null, hold), "hold");
  assert.equal(nextPlanStep("fit", hold), "hold");
  assert.equal(nextPlanStep(null, room), "fit");
  assert.equal(nextPlanStep("fit", room), "fit");
  assert.equal(nextPlanStep("hold", room), "again");
  // And it stays said: a later look does not turn it into the plan list.
  assert.equal(nextPlanStep("again", room), "again");
});

test("the card looks again only while on hold, and only for a while after the person left for the plan page", () => {
  assert.equal(shouldWatch("hold", null, NOW), false);
  assert.equal(shouldWatch("hold", NOW, NOW + 60_000), true);
  assert.equal(shouldWatch("hold", NOW, NOW + WATCH_FOR_MS - 1), true);
  assert.equal(shouldWatch("hold", NOW, NOW + WATCH_FOR_MS), false);
  assert.equal(shouldWatch("fit", NOW, NOW + 60_000), false);
  assert.equal(shouldWatch("again", NOW, NOW + 60_000), false);
  assert.equal(shouldWatch(null, NOW, NOW + 60_000), false);
  // A kept result is looked at once more when it is old, and only on hold.
  assert.equal(staleHold(payloadOf(HOLD), NOW + STALE_AFTER_MS), false);
  assert.equal(staleHold(payloadOf(HOLD), NOW + STALE_AFTER_MS + 1), true);
  assert.equal(staleHold(payloadOf(MOVED), NOW + 86_400_000), false);
});

test("numbers, prices and days are written for the viewer's language", () => {
  const en = new CardNumbers("en-US");
  assert.equal(en.count(1500), "1,500");
  assert.equal(en.usd(7.99), "$7.99");
  assert.equal(en.usd(39), "$39");
  assert.equal(en.day(NEW_YEAR), "Jan 1");
  const es = new CardNumbers("es_ES");
  assert.equal(es.count(1500), "1.500");
  assert.match(es.usd(7.99), /^7,99\s?(US)?\$$/);
  assert.match(es.day(NEW_YEAR), /^1 ene/);
  assert.match(new CardNumbers("pt-BR").day(NEW_YEAR), /^1 de jan/);
  // A host that names no language, or not one, still gets numbers.
  assert.equal(new CardNumbers(undefined).count(10), "10");
  assert.equal(new CardNumbers("not a locale").count(10), "10");
  // The first of the month is said where the month is counted, whatever the
  // viewer's own zone: never a day on which the count is still closed.
  assert.equal(en.day(NEW_YEAR + 3 * 3_600_000), "Jan 1");
});

// ---------------------------------------------------------------- the faces

test("on hold: what is used, what waits, and the one plan put forward", () => {
  const face = planFace(payloadOf(HOLD, KEPT), "hold", screen({ kept: KEPT }));
  assert.deepEqual(face, {
    step: "hold",
    locale: "en",
    product: "Remind Me on WhatsApp",
    chip: "On hold",
    title: "This month's reminders are used",
    text: "All 10 are used. What you already set once still arrives.",
    facts: [
      ["Repeats waiting", "2"],
      ["Starts again by itself", "Jan 1"],
    ],
    offer: {
      lead: "Keep them coming",
      plan: {
        title: "Daily",
        line: "100 reminders a month",
        price: "$7.99/mo",
        small: false,
        mark: { text: "Fits you", yours: false },
      },
      go: { label: "Continue in Calypso", press: "continue" },
      compare: "Compare all plans",
    },
    keptNote:
      "Your reminder is kept here. Set it with one tap once there is room.",
  });
  // Asked through the list or the usage tool, the card keeps no reminder.
  const plain = planFace(payloadOf(HOLD), "hold", screen());
  assert.equal("keptNote" in plain, false);
  // With no repeats there is nothing waiting to count.
  const once = planFace(
    payloadOf(account({ created: 10, repeats: 0 }, AT_THE_LIMIT)),
    "hold",
    screen(),
  );
  assert.deepEqual(once.facts, [["Starts again by itself", "Jan 1"]]);
});

test("on hold on a paid plan the next plan up is put forward, and on the largest none is", () => {
  const paid = planFace(payloadOf(HOLD_PAID), "hold", screen());
  assert.equal(
    paid.text,
    "All 100 are used. What you already set once still arrives.",
  );
  assert.deepEqual(paid.offer.plan, {
    title: "Hourly",
    line: "500 reminders a month",
    price: "$37.99/mo",
    small: false,
    mark: { text: "Fits you", yours: false },
  });
  const largest = planFace(
    payloadOf(
      account({ plan: "nonstop", created: 1500, included: 1500 }, AT_THE_LIMIT),
      KEPT,
    ),
    "hold",
    screen({ kept: KEPT }),
  );
  assert.equal("offer" in largest, false);
  assert.equal("plans" in largest, false);
  assert.equal(largest.facts[1][1], "Jan 1");
  assert.ok(largest.keptNote);
});

test("compare all plans lays every paid plan in the card, with a way back", () => {
  const face = planFace(payloadOf(HOLD), "hold", screen({ comparing: true }));
  assert.equal("offer" in face, false);
  assert.deepEqual(
    face.plans.rows.map((row) => [row.title, row.line, row.price]),
    [
      ["Daily", "100 reminders a month", "$7.99/mo"],
      ["Hourly", "500 reminders a month", "$37.99/mo"],
      ["Nonstop", "1,500 reminders a month", "$97.99/mo"],
    ],
  );
  assert.equal(face.plans.back, "Back");
  assert.deepEqual(face.plans.go, {
    label: "Choose Daily in Calypso",
    press: "choose",
  });
  // One paid plan is nothing to compare.
  const one = planFace(
    payloadOf(account({ created: 10, plans: [API_PLANS[0]] }, AT_THE_LIMIT)),
    "hold",
    screen(),
  );
  assert.equal("compare" in one.offer, false);
});

test("which plan fits: what is set, said from the real numbers, and every paid plan marked", () => {
  const face = planFace(payloadOf(account({ created: 10 })), "fit", screen());
  assert.equal(face.chip, "Free plan");
  assert.equal(face.title, "About 45 reminders a month");
  assert.equal(
    face.text,
    "Going by what you have set: your 2 repeats alone send 38 times a month.",
  );
  assert.deepEqual(face.facts, [
    ["Your plan includes", "10"],
    ["Used this month", "10"],
  ]);
  assert.deepEqual(face.bar, { share: 1, low: false });
  assert.deepEqual(
    face.plans.rows.map((row) => [row.title, row.mark?.text, row.small]),
    [
      ["Daily", "Fits you", false],
      ["Hourly", undefined, false],
      ["Nonstop", undefined, false],
    ],
  );
  assert.equal(face.plans.go.label, "Choose Daily in Calypso");
  assert.equal("back" in face.plans, false);
  assert.equal("offer" in face, false);

  // On a paid plan the chip is its name, and its row says it is theirs.
  const paid = planFace(
    payloadOf(
      account({
        plan: "daily",
        created: 85,
        included: 100,
        per_month: 900,
        fits: "nonstop",
      }),
    ),
    "fit",
    screen(),
  );
  assert.equal(paid.chip, "Daily plan");
  assert.deepEqual(paid.bar, { share: 0.85, low: true });
  assert.deepEqual(
    paid.plans.rows.map((row) => [row.line, row.mark?.text, row.small]),
    [
      ["100 reminders a month", "Your plan", false],
      ["500 reminders a month · too small", undefined, true],
      ["1,500 reminders a month", "Fits you", false],
    ],
  );
  assert.equal(paid.plans.rows[0].mark.yours, true);
  assert.equal(paid.plans.go.label, "Choose Nonstop in Calypso");
  // The plan they have fits: the button names no plan.
  const fine = planFace(payloadOf(MOVED), "fit", screen());
  assert.equal(fine.plans.go.label, "See the plans in Calypso");
});

test("which plan fits: one repeat, no repeats, and nothing set each get their own words", () => {
  const text = (extra) =>
    planFace(payloadOf(account(extra)), "fit", screen()).text;
  assert.equal(
    text({ repeats: 1, repeat_sends: 30, per_month: 32 }),
    "Going by what you have set: your repeat alone sends 30 times a month.",
  );
  assert.equal(
    text({ repeats: 0, repeat_sends: 0, per_month: 4 }),
    "Going by what you have set for the next 30 days.",
  );
  // A yearly repeat is no story of its own.
  assert.equal(
    text({ repeats: 1, repeat_sends: 1, per_month: 4 }),
    "Going by what you have set for the next 30 days.",
  );
  const nothing = planFace(payloadOf(NOTHING_SET), "fit", screen());
  assert.equal(nothing.title, "Your reminders this month");
  assert.equal(
    nothing.text,
    "2 of 10 are used so far. A repeat counts each time it sends.",
  );
  assert.equal(nothing.plans.go.label, "See the plans in Calypso");
});

test("on again: the new plan is named, and the kept reminder is asked for in the person's own words", () => {
  const moved = planFace(
    payloadOf(MOVED),
    "again",
    screen({ heldOn: "free", kept: KEPT }),
  );
  assert.equal(moved.chip, "On again");
  assert.equal(moved.title, "Your reminders are on again");
  assert.equal(moved.text, "You're on Daily now: 100 reminders a month.");
  assert.deepEqual(moved.facts, [["Reminders this month", "11 of 100"]]);
  assert.deepEqual(moved.bar, { share: 0.11, low: false });
  assert.deepEqual(moved.again, {
    kept: { text: "Call mom", when: "Wed, Dec 30, 9:00 AM" },
    label: "Set it now",
    press: "set_it",
    say: "Set my reminder “Call mom” for Wed, Dec 30, 9:00 AM.",
  });
  const weekly = planFace(
    payloadOf(MOVED),
    "again",
    screen({ heldOn: "free", kept: KEPT_WEEKLY }),
  ).again;
  assert.equal(
    weekly.kept.when,
    "Wed, Dec 30, 9:00 AM · Every week, until 2027-03-01",
  );
  assert.equal(
    weekly.say,
    "Set my reminder “Call mom” for Wed, Dec 30, 9:00 AM (Every week, until 2027-03-01).",
  );
  // A reminder's own words are placed once, and never read as a line's places.
  const odd = { ...KEPT, text: "Pay {when} {text}" };
  assert.equal(
    planFace(payloadOf(MOVED), "again", screen({ kept: odd })).again.say,
    "Set my reminder “Pay {when} {text}” for Wed, Dec 30, 9:00 AM.",
  );
});

test("on again with the same plan, or with nothing kept, says so and offers the list", () => {
  // The month began again: the plan did not change.
  const month = planFace(
    payloadOf(account({ month: "2027-01", created: 0 })),
    "again",
    screen({ heldOn: "free" }),
  );
  assert.equal(month.text, "You have 10 reminders this month.");
  assert.deepEqual(month.again, {
    label: "See my reminders",
    press: "see_reminders",
    say: "Show my upcoming reminders.",
  });
  // A card that never saw the hold does not claim a change.
  assert.equal(
    planFace(payloadOf(MOVED), "again", screen()).text,
    "You have 100 reminders this month.",
  );
});

test("the faces speak Spanish and Portuguese with the same numbers", () => {
  const es = planFace(
    payloadOf(HOLD, KEPT),
    "hold",
    screen({ locale: "es-MX", kept: KEPT }),
  );
  assert.equal(es.locale, "es");
  assert.equal(es.chip, "En pausa");
  assert.equal(es.offer.plan.line, "100 recordatorios al mes");
  assert.equal(es.offer.plan.mark.text, "Te conviene");
  assert.equal(es.offer.go.label, "Continuar en Calypso");
  const pt = planFace(
    payloadOf(MOVED),
    "again",
    screen({ locale: "pt-BR", heldOn: "free", kept: KEPT }),
  );
  assert.equal(
    pt.text,
    "Agora você está no plano Daily: 100 lembretes por mês.",
  );
  assert.equal(pt.again.label, "Agendar agora");
  assert.match(pt.again.say, /^Agende meu lembrete “Call mom” para /);
  // Any other language reads English.
  assert.equal(
    planFace(payloadOf(HOLD), "hold", screen({ locale: "fr" })).chip,
    "On hold",
  );
});

test("the words exist in the three languages with the same lines and the same places", () => {
  const shape = (value) =>
    typeof value === "string"
      ? (value.match(/\{\w+\}/g) ?? []).sort().join(",")
      : Object.fromEntries(
          Object.entries(value).map(([key, inner]) => [key, shape(inner)]),
        );
  assert.deepEqual(shape(PLAN_COPY.es), shape(PLAN_COPY.en));
  assert.deepEqual(shape(PLAN_COPY.pt), shape(PLAN_COPY.en));
  const lines = (value) =>
    typeof value === "string" ? [value] : Object.values(value).flatMap(lines);
  for (const locale of ["en", "es", "pt"]) {
    for (const line of lines(PLAN_COPY[locale])) {
      assert.ok(line.trim(), locale);
      // The product's own rule: a person sends a message to their number.
      // Nothing is connected, linked or paired, and there is no code.
      assert.doesNotMatch(
        line,
        /\b(connect|link|pair|code|conect|vincul|enlace|enlaz|empareja|c[oó]dig|parea)/i,
        `${locale}: ${line}`,
      );
    }
  }
});

// ------------------------------------------------------------ the switch

test("without the plan switch nothing of the plan is offered, carried or said", async () => {
  answers["GET /reminders/account"] = { body: HOLD };
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  const before = { firstRun: FIRST_RUN_ON, listCard: LIST_ON };
  const [plain, off] = await Promise.all([
    connect({ ...before, app: "chatgpt" }),
    connect({ ...before, planCards: PlanCardRollout.off(), app: "chatgpt" }),
  ]);
  assert.deepEqual(await off.listTools(), await plain.listTools());
  assert.deepEqual(await off.listResources(), await plain.listResources());
  const names = (await off.listTools()).tools.map((tool) => tool.name);
  assert.equal(names.includes("reminders-usage"), false);
  assert.equal(names.includes("reminders-usage-watch"), false);

  const listed = await call(off, "reminders-list");
  assert.deepEqual(listed, await call(plain, "reminders-list"));
  assert.equal("meter" in readListPayload(listed), false);
  assert.equal(readPlanPayload(listed), null);
  // The list alone is asked for: the account is not read for it.
  assert.equal(asked("/reminders/account"), 0);

  const refused = await call(off, "reminders-create", CALL_MOM);
  assert.deepEqual(refused, await call(plain, "reminders-create", CALL_MOM));
  assert.equal(readPlanPayload(refused), null);
  assert.deepEqual(Object.keys(json(refused)), [
    "created",
    "reason",
    "next_step",
  ]);
  assert.equal(json(refused).reason, "monthly_limit");
  assert.doesNotMatch(json(refused).next_step, /plan/i);

  // And the API is never asked for the month ahead: every read of the
  // account, by any tool, is the plain one it always was.
  for (const client of [plain, off]) {
    await call(client, "reminders-status");
    await call(client, "reminders-first-run-watch");
    await call(client, "reminders-list", { show: "recent" });
  }
  assert.ok(accountReads().length > 0);
  assert.deepEqual([...new Set(accountReads())], ["plain"]);
  assert.equal(
    calls.some((one) => "plan" in one.query),
    false,
  );

  for (const env of [
    {},
    { REMINDERS_PLAN_CARDS: "" },
    { REMINDERS_PLAN_CARDS: "off" },
  ]) {
    assert.equal(PlanCardRollout.fromEnv(env, () => LIST).on, false);
  }
  assert.equal(
    PlanCardRollout.fromEnv({ REMINDERS_PLAN_CARDS: " ON " }, () => LIST).on,
    true,
  );
});

test("switched on, two tools follow the list: one for the person's question, one for the cards alone", async () => {
  const [before, client] = await Promise.all([
    connect({ firstRun: FIRST_RUN_ON, listCard: LIST_ON }),
    connect(ALL),
  ]);
  const { tools } = await client.listTools();
  const was = (await before.listTools()).tools;
  const names = tools.map((tool) => tool.name);
  const at = names.indexOf("reminders-list");
  assert.deepEqual(names.slice(at, at + 3), [
    "reminders-list",
    "reminders-usage",
    "reminders-usage-watch",
  ]);
  assert.equal(tools.length, was.length + 2);
  // Every tool that was there is listed word for word as it was.
  for (const tool of was) {
    assert.deepEqual(
      tools.find((one) => one.name === tool.name),
      tool,
    );
  }
  // And what the server says of itself has not changed.
  assert.equal(client.getInstructions(), before.getInstructions());

  const named = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  const usageTool = named["reminders-usage"];
  const watch = named["reminders-usage-watch"];
  // The plan faces are drawn on the list card's page.
  assert.equal(usageTool._meta.ui.resourceUri, LIST.uri);
  assert.equal(watch._meta.ui.resourceUri, LIST.uri);
  assert.equal(usageTool.annotations.readOnlyHint, true);
  assert.equal(usageTool._meta.ui.visibility, undefined);
  // Kept from the model: the host calls it for the card.
  assert.deepEqual(watch._meta.ui.visibility, ["app"]);
  assert.equal(watch.annotations.readOnlyHint, true);
  assert.match(watch.description, /cards only/);
  // The directory's scan held the first listing back: it spoke of the plans
  // on offer and of where a plan is changed. The listing says what is read.
  assert.equal(usageTool.title, "Reminders this month");
  assert.doesNotMatch(
    `${usageTool.title} ${usageTool.description}`,
    /\bplans?\b|on offer|change_plan_at|\bfits\b/i,
  );
  // What a directory review reads says what the tools do, and sells nothing.
  for (const tool of [usageTool, watch]) {
    assert.doesNotMatch(
      tool.description,
      /\$|\d+\.\d\d|\bfree\b|trial|upgrade|discount|daily|hourly|nonstop/i,
      tool.name,
    );
  }
  // The page keeps answering at the address it had before the plan faces.
  const { resources } = await client.listResources();
  const uris = resources.map((resource) => resource.uri);
  assert.ok(uris.includes(LIST.uri));
  assert.ok(uris.includes("ui://reminders/list-30efad040928.html"));
  const old = await client.readResource({
    uri: "ui://reminders/list-30efad040928.html",
  });
  assert.equal(old.contents[0].text, LIST_PAGE);
});

test("the plan's tools need the list's own scope and no other, and stand without the other cards", async () => {
  const reader = await connect({ ...ALL, scopes: ["reminders:read"] });
  const names = (await reader.listTools()).tools.map((tool) => tool.name);
  assert.ok(names.includes("reminders-usage"));
  assert.ok(names.includes("reminders-usage-watch"));
  assert.equal(names.includes("reminders-create"), false);
  // With the plan switch alone, the list has no card and stays as it was;
  // the plan's own tool still brings the page.
  const alone = await connect({ planCards: PLAN_ON });
  const { tools } = await alone.listTools();
  const named = Object.fromEntries(tools.map((tool) => [tool.name, tool]));
  assert.equal(named["reminders-list"]._meta, undefined);
  assert.equal(named["reminders-usage"]._meta.ui.resourceUri, LIST.uri);
  assert.equal(INSTRUCTIONS, alone.getInstructions());
  const listed = await call(alone, "reminders-list");
  assert.equal("summary" in json(listed), false);
  assert.equal(asked("/reminders/account"), 0);
});

test("only the plan's own reader asks the API for the month ahead", async () => {
  const client = await connect({ ...ALL, app: "chatgpt" });
  const reads = async (name, args) => {
    calls.length = 0;
    await call(client, name, args);
    return accountReads();
  };
  // The tools that show the plan: one read of the account each, the plan's.
  assert.deepEqual(await reads("reminders-usage"), ["with the plan"]);
  assert.deepEqual(await reads("reminders-usage-watch", { was: "hold" }), [
    "with the plan",
  ]);
  assert.deepEqual(await reads("reminders-list"), ["with the plan"]);
  // Everyone else reads the account as before, the card that polls it too.
  assert.deepEqual(await reads("reminders-status"), ["plain"]);
  assert.deepEqual(await reads("reminders-first-run-watch"), ["plain"]);
  answers["POST /reminders"] = { status: 201, body: { reminder: REMINDER } };
  assert.deepEqual(await reads("reminders-create", CALL_MOM), []);
  // A reminder kept for a new person is the first run's business.
  answers["POST /reminders"] = {
    status: 201,
    body: { reminder: { ...REMINDER, state: "held", due_utc: null } },
  };
  assert.deepEqual(await reads("reminders-create", CALL_MOM), ["plain"]);
  // A reminder asked for with none left is the plan's.
  answers["GET /reminders/account"] = { body: HOLD };
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  assert.deepEqual(await reads("reminders-create", CALL_MOM), [
    "with the plan",
  ]);
  // Any other refusal is not.
  answers["POST /reminders"] = refusal(409, "stopped");
  assert.deepEqual(await reads("reminders-create", CALL_MOM), ["plain"]);
});

// ----------------------------------------------------------------- the list

test("the list carries the month's reminders to its card, and says nothing more in words", async () => {
  const client = await connect({ ...ALL, app: "chatgpt" });
  const listed = await call(client, "reminders-list");
  assert.deepEqual(readListPayload(listed).meter, { used: 6, allowed: 10 });
  assert.equal(readPlanPayload(listed), null);
  const answer = json(listed);
  assert.equal(answer.on_card, true);
  assert.match(answer.summary, /^1 upcoming reminder\./);
  assert.equal("usage" in answer, false);
  assert.equal("on_hold" in answer, false);
  assert.equal(asked("/reminders/account"), 1);

  answers["GET /reminders/account"] = { body: LOW };
  const low = readListPayload(await call(client, "reminders-list"));
  assert.equal(runningLow(low.meter), true);
});

test("an account with no plan of the reminders line, or one that cannot be read, gets the list as it was", async () => {
  const client = await connect({ ...ALL, app: "chatgpt" });
  const before = await connect({ listCard: LIST_ON, app: "chatgpt" });
  const was = await call(before, "reminders-list");
  answers["GET /reminders/account"] = { body: ACCOUNT };
  assert.deepEqual(await call(client, "reminders-list"), was);
  answers["GET /reminders/account"] = refusal(503, "service_unavailable");
  assert.deepEqual(await call(client, "reminders-list"), was);
  // Used up, and not on the reminders line: no plan to show, so the list.
  answers["GET /reminders/account"] = { body: { ...ACCOUNT, ...AT_THE_LIMIT } };
  assert.deepEqual(await call(client, "reminders-list"), was);
});

test("asked for the list at the limit, the card says the month is used, and the words still say the list", async () => {
  answers["GET /reminders/account"] = { body: HOLD };
  const client = await connect({ ...ALL, app: "chatgpt" });
  const listed = await call(client, "reminders-list");
  // The same standing the usage tool would hand over, with nothing kept.
  const standing = readPlanPayload(listed);
  assert.deepEqual(standing, {
    ...payloadOf(HOLD),
    serverNowMs: standing.serverNowMs,
  });
  assert.equal(standing.onHold, true);
  assert.equal(readListPayload(listed), null);
  const answer = json(listed);
  assert.equal(answer.reminders.length, 1);
  assert.equal(answer.on_card, true);
  assert.equal(answer.on_hold, true);
  assert.equal(answer.change_plan_at, CHOOSER);
  assert.deepEqual(answer.usage, HOLD.usage);
  assert.match(
    answer.summary,
    /^1 upcoming reminder\. Next: "Call Ana about the quote".* New reminders are on hold: all 10 of this month's reminders are used\./,
  );
});

// --------------------------------------------------- a reminder at the limit

test("a reminder asked for with none left is answered with how the plan stands, and the card keeps it", async () => {
  answers["GET /reminders/account"] = { body: HOLD };
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  const client = await connect({ ...ALL, app: "chatgpt" });
  const asking = {
    ...CALL_MOM,
    repeat: { every: "weekly", until: "2027-03-01" },
  };
  const result = await call(client, "reminders-create", asking);
  assert.notEqual(result.isError, true);
  const answer = json(result);
  assert.equal(answer.created, false);
  assert.equal(answer.reason, "monthly_limit");
  assert.equal(answer.on_card, true);
  assert.equal(answer.on_hold, true);
  assert.equal(answer.change_plan_at, CHOOSER);
  assert.deepEqual(answer.usage, HOLD.usage);
  assert.match(
    answer.next_step,
    /^Not set: all 10 of this month's reminders are used\./,
  );
  assert.equal("summary" in answer, false);
  // The reminder travels in the card's part only, as the person said it.
  const payload = readPlanPayload(result);
  assert.deepEqual(payload.kept, KEPT_WEEKLY);
  assert.equal(payload.onHold, true);
  assert.equal(JSON.stringify(answer).includes("Call mom"), false);
  // Nothing new was written: one refused create, one read of the account.
  assert.deepEqual(
    calls.map((one) => `${one.method} ${one.path}`),
    ["POST /reminders", "GET /reminders/account"],
  );
  // It is drawn on the page the tool already brings.
  const { tools } = await client.listTools();
  const create = tools.find((tool) => tool.name === "reminders-create");
  assert.equal(create._meta.ui.resourceUri, FIRST_RUN.uri);

  // An app not seen drawing that page is told of no card, and still handed the numbers.
  const elsewhere = json(
    await call(
      await connect({ ...ALL, app: "Claude" }),
      "reminders-create",
      CALL_MOM,
    ),
  );
  assert.equal(elsewhere.on_card, false);
  assert.equal(elsewhere.usage.plans.length, 3);
});

test("a plan that cannot be read, or an account with none, leaves the refusal as it was", async () => {
  answers["POST /reminders"] = refusal(429, "monthly_limit");
  const client = await connect({ ...ALL, app: "chatgpt" });
  const before = await connect({
    firstRun: FIRST_RUN_ON,
    listCard: LIST_ON,
    app: "chatgpt",
  });
  const used = {
    ...ACCOUNT,
    ...AT_THE_LIMIT,
    usage: { month: "2026-12", created: 20, included: 20 },
  };
  for (const body of [used, HEALTHY]) {
    answers["GET /reminders/account"] = { body };
    const refused = await call(client, "reminders-create", CALL_MOM);
    assert.deepEqual(refused, await call(before, "reminders-create", CALL_MOM));
    assert.equal(readPlanPayload(refused), null);
  }
  answers["GET /reminders/account"] = refusal(503, "service_unavailable");
  const refused = json(await call(client, "reminders-create", CALL_MOM));
  assert.deepEqual(Object.keys(refused), ["created", "reason", "next_step"]);
  // Any other refusal is not taken for a month that is used.
  answers["GET /reminders/account"] = { body: HOLD };
  answers["POST /reminders"] = refusal(409, "stopped");
  const stopped = await call(client, "reminders-create", CALL_MOM);
  assert.equal(json(stopped).reason, "stopped");
  assert.equal(readPlanPayload(stopped), null);
});

test("with room, a reminder is set exactly as before", async () => {
  answers["POST /reminders"] = { status: 201, body: { reminder: REMINDER } };
  const [client, before] = await Promise.all([
    connect({ ...ALL, app: "chatgpt" }),
    connect({ firstRun: FIRST_RUN_ON, listCard: LIST_ON, app: "chatgpt" }),
  ]);
  const made = await call(client, "reminders-create", CALL_MOM);
  assert.deepEqual(made, await call(before, "reminders-create", CALL_MOM));
  assert.equal(json(made).created, true);
  assert.equal(asked("/reminders/account"), 0);
});

// ------------------------------------------------------------ the two tools

test("asked about the plan, the tool answers the API's numbers with the one line to say and the card's part", async () => {
  const client = await connect({ ...ALL, app: "chatgpt" });
  const result = await call(client, "reminders-usage");
  assert.deepEqual(json(result), {
    summary:
      "6 of 10 of this month's reminders are used. What is set now sends about 45 a month: Daily is the plan that fits.",
    on_card: true,
    on_hold: false,
    change_plan_at: CHOOSER,
    usage: HEALTHY.usage,
  });
  const payload = readPlanPayload(result);
  assert.equal(payload.onHold, false);
  assert.equal(payload.fits, "daily");
  assert.deepEqual(payload.plans, PLANS);
  assert.equal(nextPlanStep(null, payload), "fit");
  // At the limit it still answers: that is when a person most needs it.
  answers["GET /reminders/account"] = { body: HOLD };
  const held = await call(client, "reminders-usage");
  assert.equal(json(held).on_hold, true);
  assert.equal(nextPlanStep(null, readPlanPayload(held)), "hold");
});

test("a host not seen drawing the page is told of no card; an account with no plan gets the API's numbers as they came", async () => {
  const elsewhere = await call(
    await connect({ ...ALL, app: "Claude" }),
    "reminders-usage",
  );
  assert.equal(json(elsewhere).on_card, false);
  assert.equal(json(elsewhere).usage.plans.length, 3);
  answers["GET /reminders/account"] = { body: ACCOUNT };
  const plain = await call(
    await connect({ ...ALL, app: "chatgpt" }),
    "reminders-usage",
  );
  assert.deepEqual(json(plain), { usage: ACCOUNT.usage });
  assert.equal(readPlanPayload(plain), null);
  // An account that cannot be read is a failure said plainly, not a guess.
  answers["GET /reminders/account"] = refusal(503, "service_unavailable");
  const failed = await call(await connect(ALL), "reminders-usage");
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /Could not read the plan\./);
});

test("the card's own look reads the plan and says only whether reminders are on hold", async () => {
  answers["GET /reminders/account"] = { body: HOLD };
  const client = await connect(ALL);
  const held = await call(client, "reminders-usage-watch", { was: "hold" });
  assert.deepEqual(json(held), { on_hold: true });
  assert.equal(readPlanPayload(held).onHold, true);
  answers["GET /reminders/account"] = { body: MOVED };
  const room = await call(client, "reminders-usage-watch", { was: "hold" });
  assert.deepEqual(json(room), { on_hold: false });
  const payload = readPlanPayload(room);
  assert.equal(payload.planTitle, "Daily");
  assert.equal(nextPlanStep("hold", payload), "again");
  // It only reads: nothing but the account was asked for.
  assert.deepEqual(
    [...new Set(calls.map((one) => `${one.method} ${one.path}`))],
    ["GET /reminders/account"],
  );
  // The card can only name the views and buttons it has.
  assert.deepEqual(PLAN_SHOWING, ["list", "hold", "fit", "again"]);
  assert.equal(PLAN_PRESSES.length, 6);
  for (const args of [{ was: "paused" }, { pressed: "buy" }]) {
    const refused = await call(client, "reminders-usage-watch", args);
    assert.equal(refused.isError, true);
  }
});

test("the upgrade link is the API's page, asked to open on its plan chooser", () => {
  assert.equal(chooserLink(UPGRADE), CHOOSER);
  // What the page already carries is kept, and the ask is not said twice.
  assert.equal(
    chooserLink(`${UPGRADE}?team=t1&manage=people`),
    `${UPGRADE}?team=t1&manage=plans`,
  );
  assert.equal(chooserLink(CHOOSER), CHOOSER);
  assert.equal(chooserLink("not a link"), "not a link");
});
