// The first-run card's behaviour, with no page: what it shows for each
// answer, when it looks again, and when it stops.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  FirstRunController,
  WATCH_EVERY_MS,
} from "../dist/firstRun/FirstRunController.js";
import { fill, firstRunLocale } from "../dist/firstRun/FirstRunCopy.js";
import { onAPhone } from "../dist/firstRun/FirstRunDevice.js";
import {
  FIRST_RUN_KEY,
  readFirstRunPayload,
} from "../dist/firstRun/FirstRunPayload.js";
import {
  clockNow,
  knownZone,
  timePassed,
  wallClock,
  whenWords,
  zoneCity,
} from "../dist/firstRun/FirstRunTimes.js";

// 2026-12-06 20:42 UTC: 15:42 in Bogota, 17:42 in Sao Paulo.
const NOW = Date.UTC(2026, 11, 6, 20, 42);
const REMINDER = {
  id: "kept1",
  text: "Call mom",
  dueLocal: "2026-12-07T09:00",
};
const LINK = {
  secondsLeft: 900,
  url: "https://wa.me/17542879136?text=Send%20my%20reminders",
  svg: "<svg></svg>",
};

const payload = (step, extra = {}) => ({
  v: 1,
  step,
  locale: "en",
  zoneConfirmed: false,
  reminder: REMINDER,
  ...extra,
});
const result = (found) => ({ _meta: { [FIRST_RUN_KEY]: found } });

/** A card on a stand-in host and a clock the test moves by hand. */
function card({
  phone = false,
  opens = true,
  zone = "America/Sao_Paulo",
} = {}) {
  const made = { start: [], watch: [], opened: [], told: [] };
  let now = NOW;
  let timer;
  const answers = { start: [], watch: [] };
  const next = (list) => {
    const found = list.shift();
    if (found instanceof Error) return Promise.reject(found);
    return Promise.resolve(found === undefined ? {} : result(found));
  };
  const faces = [];
  const controller = new FirstRunController(
    {
      start: (args) => {
        made.start.push(args);
        return next(answers.start);
      },
      watch: (args) => {
        made.watch.push(args);
        return next(answers.watch);
      },
      openLink: async (url) => {
        made.opened.push(url);
        return opens;
      },
      tell: (said) => made.told.push(said),
      onAPhone: () => phone,
      zone: () => zone,
    },
    {
      now: () => now,
      after: (ms, then) => {
        timer = { ms, then };
        return () => {
          timer = undefined;
        };
      },
    },
    (face) => faces.push(face),
  );
  return {
    controller,
    made,
    answers,
    face: () => faces.at(-1),
    waiting: () => Boolean(timer),
    /** Lets the waiting look happen, `ms` later. */
    async tick(ms = WATCH_EVERY_MS) {
      now += ms;
      const due = timer;
      timer = undefined;
      due?.then();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

// ----------------------------------------------------------------- reading

test("a result with no payload the card can trust shows nothing", () => {
  assert.equal(readFirstRunPayload(undefined), null);
  assert.equal(readFirstRunPayload({ _meta: {} }), null);
  assert.equal(readFirstRunPayload(result({ v: 2, step: "send" })), null);
  assert.equal(readFirstRunPayload(result({ v: 1, step: "linked" })), null);
});

test("the payload is read field by field, and only WhatsApp's own link gets through", () => {
  const read = readFirstRunPayload(
    result({
      v: 1,
      step: "waiting",
      locale: "fr",
      zoneConfirmed: "yes",
      reminder: { ...REMINDER, extra: 1 },
      zone: "America/Bogota",
      last4: "4756",
      link: {
        secondsLeft: 61.9,
        url: "https://evil.example/wa.me",
        svg: "<script>",
      },
      more: "ignored",
    }),
  );
  assert.deepEqual(read, {
    v: 1,
    step: "waiting",
    locale: "en",
    zoneConfirmed: false,
    reminder: REMINDER,
    zone: "America/Bogota",
    last4: "4756",
    link: { secondsLeft: 61 },
  });
  assert.equal(
    readFirstRunPayload(result(payload("send", { reminder: { id: "x" } })))
      .reminder,
    undefined,
  );
});

// ------------------------------------------------------------------- times

test("a wall-clock time is said from today on the person's own clock", () => {
  const words = { today: "Today", tomorrow: "Tomorrow" };
  const say = (due, zone = "America/Bogota", locale = "en") =>
    whenWords(due, zone, NOW, locale, words);
  assert.equal(wallClock("America/Bogota", NOW), "2026-12-06T15:42");
  assert.equal(say("2026-12-06T17:30"), "Today, 5:30 PM");
  assert.equal(say("2026-12-07T09:00"), "Tomorrow, 9:00 AM");
  assert.equal(say("2026-12-14T09:00"), "Mon, Dec 14, 9:00 AM");
  // The same instant is already tomorrow in Tokyo.
  assert.equal(wallClock("Asia/Tokyo", NOW), "2026-12-07T05:42");
  assert.equal(say("2026-12-07T09:00", "Asia/Tokyo"), "Today, 9:00 AM");
  assert.match(
    whenWords("2026-12-07T09:00", "America/Bogota", NOW, "es", {
      today: "Hoy",
      tomorrow: "Mañana",
    }),
    /^Mañana, 9:00/,
  );
  assert.equal(say("soon"), "soon");
  assert.equal(clockNow("America/Bogota", NOW, "en"), "3:42 PM");
  assert.equal(zoneCity("America/Sao_Paulo"), "Sao Paulo");
});

test("a time has passed when the person's own clock says so", () => {
  assert.equal(timePassed("2026-12-06T15:42", "America/Bogota", NOW), true);
  assert.equal(timePassed("2026-12-06T15:43", "America/Bogota", NOW), false);
  // 15:00 has gone by in Bogota and not yet in Honolulu.
  assert.equal(timePassed("2026-12-06T15:00", "Pacific/Honolulu", NOW), false);
  assert.equal(knownZone("America/Bogota"), true);
  assert.equal(knownZone("Bogota/Nowhere"), false);
  assert.equal(knownZone(undefined), false);
});

test("the language is the person's own where reminders speak it", () => {
  assert.equal(firstRunLocale("es-CO"), "es");
  assert.equal(firstRunLocale("pt_BR"), "pt");
  assert.equal(firstRunLocale("fr"), "en");
  assert.equal(firstRunLocale(undefined), "en");
  assert.equal(fill("{a} and {b}", { a: "one" }), "one and {b}");
});

test("a phone is told from a computer by its screen", () => {
  assert.equal(onAPhone({ screen: 390, touch: true }), true);
  assert.equal(onAPhone({ screen: 820, touch: true }), false);
  assert.equal(onAPhone({ screen: 390, touch: false }), false);
  assert.equal(onAPhone({ platform: "mobile" }), true);
  assert.equal(onAPhone({ platform: "web" }), false);
});

// -------------------------------------------------------------------- flow

test("it opens on the reminder with the device's zone, and waits for nothing", () => {
  const { controller, face, waiting, made } = card();
  controller.show(payload("send"));
  assert.deepEqual(face(), {
    step: "send",
    locale: "en",
    zoneConfirmed: false,
    busy: false,
    showCode: false,
    onAPhone: false,
    reminder: REMINDER,
    zone: "America/Sao_Paulo",
  });
  assert.equal(waiting(), false);
  assert.deepEqual(made.watch, []);
  controller.show(null);
  assert.equal(face(), null);
});

test("on a computer the press confirms the zone, shows the code and watches until it is set", async () => {
  const { controller, face, made, answers, tick, waiting } = card();
  controller.show(payload("send"));
  answers.start.push(
    payload("waiting", {
      zoneConfirmed: true,
      zone: "America/Sao_Paulo",
      link: LINK,
    }),
  );
  const pressed = controller.press();
  assert.equal(face().busy, true);
  await pressed;
  assert.deepEqual(made.start, [
    { time_zone: "America/Sao_Paulo", language: "en" },
  ]);
  // The phone points its camera at the screen: nothing is opened here.
  assert.deepEqual(made.opened, []);
  assert.equal(face().step, "waiting");
  assert.equal(face().showCode, true);
  assert.equal(face().link.svg, LINK.svg);
  assert.equal(waiting(), true);

  // A look returns the seconds only: the link the press gave is kept.
  answers.watch.push(payload("waiting", { link: { secondsLeft: 890 } }));
  await tick();
  assert.deepEqual(made.watch, [{ reminder_id: "kept1" }]);
  assert.equal(face().link.url, LINK.url);
  assert.equal(face().link.secondsLeft, 890);

  answers.watch.push(payload("one_tap", { link: { secondsLeft: 880 } }));
  await tick();
  assert.equal(face().step, "one_tap");

  answers.watch.push(
    payload("set", { zoneConfirmed: true, last4: "4756", reminder: undefined }),
  );
  await tick();
  assert.equal(face().step, "set");
  // The end keeps the reminder it was about.
  assert.deepEqual(face().reminder, REMINDER);
  assert.equal(face().last4, "4756");
  assert.equal(face().link, undefined);
  assert.equal(face().showCode, false);
  assert.equal(waiting(), false);
  assert.equal(made.told.length, 1);
  assert.match(made.told[0], /reminder is set\. Do not set it again/);
});

test("on the phone the press opens WhatsApp, and the code shows only if it would not open", async () => {
  const opens = card({ phone: true });
  opens.controller.show(payload("send"));
  opens.answers.start.push(payload("waiting", { link: LINK }));
  await opens.controller.press();
  assert.deepEqual(opens.made.opened, [LINK.url]);
  assert.equal(opens.face().showCode, false);
  assert.equal(opens.face().onAPhone, true);
  // Pressed again while waiting, it opens the same message.
  await opens.controller.press();
  assert.deepEqual(opens.made.opened, [LINK.url, LINK.url]);
  assert.equal(opens.made.start.length, 1);

  const stuck = card({ phone: true, opens: false });
  stuck.controller.show(payload("send"));
  stuck.answers.start.push(payload("waiting", { link: LINK }));
  await stuck.controller.press();
  assert.equal(stuck.face().showCode, true);
});

test("the app's language is the card's, and the one the message is written in", async () => {
  const { controller, face, made, answers } = card();
  controller.show(payload("send"));
  controller.setLocale("es-419");
  assert.equal(face().locale, "es");
  answers.start.push(payload("waiting", { link: LINK }));
  await controller.press();
  assert.equal(made.start[0].language, "es");
});

test("a zone picked before the press is the one confirmed; a confirmed one cannot be changed", async () => {
  const { controller, face, made, answers } = card();
  controller.show(payload("send"));
  controller.chooseZone("Not/AZone");
  assert.equal(face().zone, "America/Sao_Paulo");
  controller.chooseZone("Europe/Madrid");
  assert.equal(face().zone, "Europe/Madrid");
  answers.start.push(payload("waiting", { link: LINK }));
  await controller.press();
  assert.equal(made.start[0].time_zone, "Europe/Madrid");

  const set = card();
  set.controller.show(
    payload("send", { zoneConfirmed: true, zone: "America/Bogota" }),
  );
  set.controller.chooseZone("Europe/Madrid");
  assert.equal(set.face().zone, "America/Bogota");
});

test("a request that vanishes early was answered no; one that ran its time is still open to send", async () => {
  const early = card();
  early.controller.show(payload("waiting", { link: LINK }));
  early.answers.watch.push(payload("send"));
  await early.tick();
  assert.equal(early.face().step, "send");
  assert.equal(early.face().note, "not_me");
  assert.equal(early.waiting(), false);

  const late = card();
  late.controller.show(
    payload("waiting", { link: { ...LINK, secondsLeft: 2 } }),
  );
  late.answers.watch.push(payload("send"));
  await late.tick();
  assert.equal(late.face().note, "still_here");
});

test("a look that fails is taken again, and gives up only past the request's time", async () => {
  const { controller, face, answers, tick, waiting } = card();
  controller.show(payload("waiting", { link: { ...LINK, secondsLeft: 60 } }));
  answers.watch.push(new Error("offline"));
  await tick();
  assert.equal(face().step, "waiting");
  assert.equal(waiting(), true);
  answers.watch.push(new Error("offline"));
  await tick(120_000);
  assert.equal(face().step, "send");
  assert.equal(face().note, "still_here");
  assert.equal(waiting(), false);
});

test("a press that fails says so and can be pressed again", async () => {
  const { controller, face, answers, made } = card();
  controller.show(payload("send"));
  answers.start.push(new Error("offline"));
  await controller.press();
  assert.equal(face().busy, false);
  assert.equal(face().note, "failed");
  assert.equal(face().step, "send");
  answers.start.push(payload("waiting", { link: LINK }));
  await controller.press();
  assert.equal(face().step, "waiting");
  assert.equal(face().note, undefined);
  assert.equal(made.start.length, 2);
});

test("for a person whose number is known the press sets the reminder at once", async () => {
  const { controller, face, answers, made, waiting } = card();
  controller.show(payload("zone", { last4: "4756", zone: "America/Bogota" }));
  // The device's own zone is shown, not the one the number suggests.
  assert.equal(face().zone, "America/Sao_Paulo");
  answers.start.push(
    payload("set", {
      zoneConfirmed: true,
      zone: "America/Sao_Paulo",
      last4: "4756",
    }),
  );
  await controller.press();
  assert.equal(face().step, "set");
  assert.equal(waiting(), false);
  assert.equal(made.told.length, 1);
  assert.deepEqual(made.opened, []);
});

test("a reminder whose time has gone by on the person's clock is said to be late", () => {
  const { controller, face } = card();
  controller.show(
    payload("send", {
      reminder: { ...REMINDER, dueLocal: "2026-12-06T09:00" },
    }),
  );
  assert.equal(face().note, "time_passed");
  // One that repeats has a next time.
  controller.show(
    payload("send", {
      reminder: { ...REMINDER, dueLocal: "2026-12-06T09:00", every: "daily" },
    }),
  );
  assert.equal(face().note, undefined);
});

test("out of view it stops looking, and looks at once when it is back", async () => {
  const { controller, face, answers, made, waiting, tick } = card();
  controller.show(payload("waiting", { link: LINK }));
  controller.pause();
  assert.equal(waiting(), false);
  answers.watch.push(payload("set", { zoneConfirmed: true }));
  controller.resume();
  await tick(0);
  assert.equal(made.watch.length, 1);
  assert.equal(face().step, "set");
  // Steps with nothing to wait for are never watched.
  for (const step of ["send", "zone", "set", "passed", "ready", "off"]) {
    const still = card();
    still.controller.show(payload(step));
    assert.equal(still.waiting(), false, step);
  }
});
