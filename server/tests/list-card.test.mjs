// REMINDERS_LIST_CARD: reminders-list comes with a card that lays the
// reminders out by day. Off, the tool is the one before it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ListCard } from "../dist/listCard/ListCard.js";
import { ListCardRollout } from "../dist/listCard/ListCardRollout.js";
import { LIST_COPY } from "../dist/listCard/ListCopy.js";
import { byDay, countdown, daysAway } from "../dist/listCard/ListDays.js";
import { listFace, ROWS_SHOWN } from "../dist/listCard/ListFace.js";
import { LIST_KEY, readListPayload } from "../dist/listCard/ListPayload.js";
import { REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import { listSummary } from "../dist/tools/ListRemindersTool.js";
import { API_BASE, fakeApi, KEY, REMINDER } from "./fakeApi.mjs";

const PAGE = "<!doctype html><title>list</title>";
const CARD = new ListCard(PAGE);
const ON = ListCardRollout.fromEnv(
  { REMINDERS_LIST_CARD: "on", REMINDERS_LIST_CARD_HOSTS: "ChatGPT" },
  () => CARD,
);
// 2026-12-06 20:42 UTC: 15:42 in Bogota.
const NOW = Date.UTC(2026, 11, 6, 20, 42);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

let answers;
let calls;
let restore;
beforeEach(() => {
  ({ answers, calls, restore } = fakeApi());
});
afterEach(() => restore());

async function connect({ listCard, app } = {}) {
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "grant:test",
    scopes: ["reminders:read", "reminders:write"],
    ...(app ? { grant: { clientName: app } } : {}),
    ...(listCard ? { listCard } : {}),
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "list-card-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}
const json = (result) =>
  JSON.parse(result.content.find((part) => part.type === "text").text);
const list = (client, args = {}) =>
  client.callTool({ name: "reminders-list", arguments: args });

/** A row as the card is handed it, due `minutes` after NOW in Bogota time. */
function row(id, minutes, more = {}) {
  const at = NOW + minutes * MINUTE;
  const local = new Date(at - 5 * HOUR).toISOString().slice(0, 16);
  return {
    id,
    text: `Reminder ${id}`,
    dueLocal: local,
    dueAtMs: at,
    state: "scheduled",
    done: false,
    ...more,
  };
}
const payload = (rows, more = {}) => ({
  v: 1,
  show: "upcoming",
  zone: "America/Bogota",
  total: rows.length,
  rows,
  ...more,
});
const face = (found, showAll = false, locale = "en") =>
  listFace(found, NOW, locale, undefined, showAll);

// ----------------------------------------------------------------- the tool

test("off, the list tool and its answer are the ones before", async () => {
  answers["GET /reminders"] = {
    body: { show: "upcoming", reminders: [REMINDER] },
  };
  const [plain, off] = await Promise.all([
    connect(),
    connect({ listCard: ListCardRollout.off() }),
  ]);
  assert.deepEqual(await off.listTools(), await plain.listTools());
  const answer = json(await list(off));
  assert.equal("summary" in answer, false);
  assert.equal("on_card" in answer, false);
  assert.equal(ListCardRollout.fromEnv({}).on, false);
});

test("on, the list brings its card and no tool is added", async () => {
  const client = await connect({ listCard: ON });
  const { tools } = await client.listTools();
  assert.equal(tools.length, 7);
  const tool = tools.find((one) => one.name === "reminders-list");
  assert.equal(tool._meta.ui.resourceUri, CARD.uri);
  assert.match(tool.description, /`summary` says in one sentence/);
  assert.equal(tool.annotations.readOnlyHint, true);
  const page = await client.readResource({ uri: CARD.uri });
  assert.equal(page.contents[0].text, PAGE);
  assert.match(CARD.uri, /^ui:\/\/reminders\/list-[0-9a-f]{12}\.html$/);
});

test("the answer keeps the whole list and adds one sentence and the card's rows", async () => {
  const second = {
    ...REMINDER,
    id: "def456",
    text: "Pay the rent",
    due_local: "2026-12-14T08:00",
    due_utc: "2026-12-14T13:00:00Z",
    repeat: { every: "monthly", until: null },
  };
  answers["GET /reminders"] = {
    body: {
      show: "upcoming",
      time_zone: "America/Bogota",
      local_time_now: "2026-12-06T15:42",
      pending_count: 2,
      reminders: [REMINDER, second],
    },
  };
  const onCard = await list(await connect({ listCard: ON, app: "chatgpt" }));
  const answer = json(onCard);
  assert.equal(answer.on_card, true);
  assert.equal(answer.reminders.length, 2);
  assert.equal(
    answer.summary,
    '2 upcoming reminders. Next: "Call Ana about the quote", on Friday 11 December 2026 at 9:00 am, in 6 days 17 hours.',
  );
  assert.deepEqual(readListPayload(onCard), {
    v: 1,
    show: "upcoming",
    zone: "America/Bogota",
    total: 2,
    rows: [
      {
        id: "abc123",
        text: "Call Ana about the quote",
        dueLocal: "2026-12-11T09:00",
        dueAtMs: Date.UTC(2026, 11, 11, 14),
        state: "scheduled",
        done: false,
      },
      {
        id: "def456",
        text: "Pay the rent",
        dueLocal: "2026-12-14T08:00",
        dueAtMs: Date.UTC(2026, 11, 14, 13),
        every: "monthly",
        state: "scheduled",
        done: false,
      },
    ],
  });
  // An app that was not seen drawing the card is not told one is there.
  const elsewhere = json(
    await list(await connect({ listCard: ON, app: "Claude" })),
  );
  assert.equal(elsewhere.on_card, false);
  assert.equal(elsewhere.reminders.length, 2);
});

test("the recent list and the empty list have their own sentence", async () => {
  answers["GET /reminders"] = (call) => ({
    body: {
      show: call.query.show ?? "upcoming",
      reminders:
        call.query.show === "recent"
          ? [
              {
                ...REMINDER,
                state: "sent",
                in_seconds: null,
                acknowledged: true,
              },
            ]
          : [],
      pending_count: 0,
    },
  });
  const client = await connect({ listCard: ON });
  const none = await list(client);
  assert.equal(json(none).summary, "Nothing is coming up.");
  assert.deepEqual(readListPayload(none).rows, []);
  const recent = await list(client, { show: "recent" });
  assert.equal(json(recent).summary, "1 reminder from the last 30 days.");
  assert.equal(readListPayload(recent).show, "recent");
  assert.equal(readListPayload(recent).rows[0].done, true);
  assert.equal(calls.at(-1).query.show, "recent");
  assert.equal(
    listSummary("recent", [], 0),
    "Nothing was sent or cancelled in the last 30 days.",
  );
});

// ------------------------------------------------------------- the payload

test("a result with no list the card can trust shows nothing", () => {
  assert.equal(readListPayload(undefined), null);
  assert.equal(readListPayload({ _meta: {} }), null);
  const wrap = (found) => ({ _meta: { [LIST_KEY]: found } });
  assert.equal(
    readListPayload(wrap({ v: 2, show: "upcoming", rows: [] })),
    null,
  );
  assert.equal(readListPayload(wrap({ v: 1, show: "all", rows: [] })), null);
  const read = readListPayload(
    wrap({
      v: 1,
      show: "upcoming",
      total: 1,
      rows: [
        row("a", 10, { extra: true }),
        { id: "b", dueLocal: "soon", state: "scheduled" },
        { id: "c", text: "", dueLocal: "2026-12-07T09:00", state: "sent" },
      ],
    }),
  );
  // A row that is not one is left out; the count never falls below the rows.
  assert.deepEqual(
    read.rows.map((one) => one.id),
    ["a", "c"],
  );
  assert.equal(read.total, 2);
  assert.equal("extra" in read.rows[0], false);
  assert.equal(read.rows[1].text, "");
});

// --------------------------------------------------------------- the days

test("days are counted on the person's own clock", () => {
  assert.equal(daysAway("2026-12-06T23:00", "America/Bogota", NOW), 0);
  assert.equal(daysAway("2026-12-07T00:10", "America/Bogota", NOW), 1);
  // The same instant is already the 7th in Tokyo.
  assert.equal(daysAway("2026-12-07T09:00", "Asia/Tokyo", NOW), 0);
  assert.equal(daysAway("2026-12-05T09:00", "America/Bogota", NOW), -1);
  const sections = byDay(
    [row("a", 10), row("b", 60), row("c", 60 * 20)],
    "America/Bogota",
    NOW,
  );
  assert.deepEqual(
    sections.map((section) => [section.daysAway, section.rows.length]),
    [
      [0, 2],
      [1, 1],
    ],
  );
});

test("a countdown is said in the units a glance takes in", () => {
  assert.deepEqual(countdown(NOW + 20_000, NOW), { unit: "now" });
  assert.deepEqual(countdown(NOW - HOUR, NOW), { unit: "now" });
  assert.deepEqual(countdown(NOW + 8 * MINUTE + 5_000, NOW), {
    unit: "minutes",
    count: 8,
  });
  assert.deepEqual(countdown(NOW + 2 * HOUR + 15 * MINUTE, NOW), {
    unit: "hours_minutes",
    hours: 2,
    minutes: 15,
  });
  assert.deepEqual(countdown(NOW + 2 * HOUR, NOW), { unit: "hours", count: 2 });
  assert.deepEqual(countdown(NOW + 5 * HOUR + 40 * MINUTE, NOW), {
    unit: "hours",
    count: 5,
  });
  assert.equal(countdown(NOW + 25 * HOUR, NOW), undefined);
  assert.equal(countdown(NOW + 7 * HOUR, NOW, 6 * HOUR), undefined);
  assert.equal(countdown(undefined, NOW), undefined);
});

// --------------------------------------------------------------- the face

test("the next reminder stands on top and the rest fall under their days", () => {
  const found = face(
    payload([
      row("a", 8),
      row("b", 135),
      row("c", 60 * 20, { every: "daily" }),
      row("d", 60 * 24 * 5),
    ]),
  );
  assert.equal(found.chip, "4 upcoming");
  assert.deepEqual(found.next, {
    id: "a",
    text: "Reminder a",
    time: "3:50 PM",
    when: "Today, 3:50 PM",
    open: true,
    soon: "in 8 min",
  });
  assert.deepEqual(
    found.sections.map((section) => [
      section.label,
      section.rows.map((one) => one.id),
    ]),
    [
      ["Today", ["b"]],
      ["Tomorrow", ["c"]],
      ["Fri, Dec 11", ["d"]],
    ],
  );
  const [today, tomorrow] = found.sections;
  assert.equal(today.rows[0].soon, "in 2 h 15 min");
  // Twenty hours off, the day and the time say it better.
  assert.equal(tomorrow.rows[0].soon, undefined);
  assert.equal(tomorrow.rows[0].repeat, "Every day");
  assert.equal(tomorrow.rows[0].when, "Tomorrow, 11:42 AM");
  assert.equal(found.zone, "Bogota time");
  assert.equal(found.empty, undefined);
  // The next one counts down through its whole last day.
  assert.equal(face(payload([row("x", 60 * 20)])).next.soon, "in 20 h");
  assert.equal(face(payload([row("x", 60 * 20)])).chip, "1 upcoming");
});

test("a long list shows a few and says how many more", () => {
  const rows = Array.from({ length: 12 }, (_, index) =>
    row(`r${index}`, 10 + index * 300),
  );
  const short = face(payload(rows, { total: 17 }));
  const shown = short.sections.reduce(
    (sum, section) => sum + section.rows.length,
    0,
  );
  assert.equal(shown, ROWS_SHOWN);
  assert.equal(short.more, 11 - ROWS_SHOWN);
  assert.equal(short.notListed, 5);
  assert.equal(short.chip, "17 upcoming");
  const all = face(payload(rows, { total: 17 }), true);
  assert.equal(all.more, 0);
  assert.equal(
    all.sections.reduce((sum, section) => sum + section.rows.length, 0),
    11,
  );
});

test("the recent list says what became of each, and offers no change", () => {
  const found = face(
    payload(
      [
        row("a", -60, { state: "sent", done: true, dueAtMs: undefined }),
        row("b", -60 * 20, { state: "sent" }),
        row("c", -60 * 30, { state: "failed" }),
        row("d", -60 * 31, { state: "cancelled", text: "" }),
      ],
      { show: "recent" },
    ),
    false,
    "es",
  );
  assert.equal(found.chip, "Últimos 30 días");
  assert.equal(found.next, undefined);
  const rows = found.sections.flatMap((section) => section.rows);
  assert.deepEqual(
    rows.map((one) => [one.status, one.look, one.open, one.soon]),
    [
      ["Hecho", "ok", false, undefined],
      ["Enviado", "ok", false, undefined],
      ["No enviado", "bad", false, undefined],
      ["Cancelado", "off", false, undefined],
    ],
  );
  assert.deepEqual(
    found.sections.map((section) => section.label),
    ["Hoy", "Ayer"],
  );
  // Words cleared a month after it ended still get a name.
  assert.equal(rows[3].text, "Recordatorio");
  assert.equal(found.zone, "Hora de Bogota");
});

test("with nothing to list, the card says so and counts nothing", () => {
  const none = face(payload([]));
  assert.equal(none.chip, "");
  assert.deepEqual(none.empty, LIST_COPY.en.empty);
  assert.deepEqual(none.sections, []);
  assert.deepEqual(
    face(payload([], { show: "recent" })).empty,
    LIST_COPY.en.emptyRecent,
  );
  // With no zone confirmed, the device's stands in and no zone is claimed.
  const unzoned = listFace(
    payload([], { zone: undefined }),
    NOW,
    "en",
    "Asia/Tokyo",
    false,
  );
  assert.equal(unzoned.zone, undefined);
});

test("the card speaks the three languages with the same lines", () => {
  const shape = (value) =>
    typeof value === "string"
      ? "text"
      : Object.fromEntries(
          Object.entries(value).map(([key, inner]) => [key, shape(inner)]),
        );
  assert.deepEqual(shape(LIST_COPY.es), shape(LIST_COPY.en));
  assert.deepEqual(shape(LIST_COPY.pt), shape(LIST_COPY.en));
  for (const locale of ["en", "es", "pt"]) {
    const { say } = LIST_COPY[locale];
    for (const line of [say.change, say.cancel]) {
      assert.match(line, /\{text\}/);
      assert.match(line, /\{when\}/);
    }
  }
});
