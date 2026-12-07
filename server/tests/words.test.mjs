import assert from "node:assert/strict";
import { test } from "node:test";
import { CalypsoApiError } from "@calypsohq/elephant-mcp-server/kit";
import {
  accountGap,
  accountNextStep,
  confirmButton,
  gapWords,
} from "../dist/accountStep.js";
import {
  plainClock,
  plainDate,
  plainDay,
  plainIn,
  plainMoment,
  plainNextMonthStart,
  plainOffset,
  plainZone,
  plainZoneWithOffset,
} from "../dist/plainTime.js";
import {
  ACCOUNT_REFUSALS,
  REFUSALS,
  refusalFor,
  refusalSentence,
} from "../dist/refusals.js";
import { reminderOf, reminderView } from "../dist/reminderView.js";
import { zonePreview } from "../dist/zonePreview.js";
import { ACCOUNT, REMINDER, UNLINKED } from "./fakeApi.mjs";

// The words the model reads are written here and nowhere else: the API
// answers in facts and codes. These tests hold each sentence to its fact.

test("a ready account needs no next step", () => {
  assert.equal(accountGap(ACCOUNT), undefined);
  assert.equal(accountNextStep(ACCOUNT), undefined);
});

test("with no number linked, the next step is to connect, with nothing to type", () => {
  assert.equal(accountGap(UNLINKED), "not_linked");
  assert.equal(
    accountNextStep(UNLINKED),
    'No WhatsApp number is linked yet, so reminders have nowhere to arrive. Ask me to connect WhatsApp and I will show a link and a QR code: you send one message that is already written, then tap "Turn on reminders". You never type a phone number or a code.',
  );
});

test("a link started and not finished says which step is left", () => {
  const pending = { ...UNLINKED, state: "pending", locale: "es" };
  assert.equal(accountGap(pending), "not_linked");
  assert.equal(
    accountNextStep(pending),
    'Linking your WhatsApp was started and not finished. If you already sent the message, tap "Activar recordatorios" in the reply on WhatsApp and tell me when it is done. If not, ask me to connect WhatsApp and I will show the link and the QR code again.',
  );
});

test("the button is named in the language of the link, English when unknown", () => {
  assert.equal(confirmButton("en"), "Turn on reminders");
  assert.equal(confirmButton("es"), "Activar recordatorios");
  assert.equal(confirmButton("pt"), "Ativar lembretes");
  assert.equal(confirmButton("fr"), "Turn on reminders");
  assert.equal(confirmButton(undefined), "Turn on reminders");
  assert.equal(confirmButton("constructor"), "Turn on reminders");
});

test("an unconfirmed zone with a suggestion is confirmed by the time there", () => {
  const suggested = {
    ...ACCOUNT,
    time_zone: null,
    time_zone_confirmed: false,
    suggested_time_zone: "Europe/Madrid",
    suggestion_source: "phone_country",
    local_time_now: "2026-12-06T21:42",
    utc_offset: "+01:00",
    can_create: false,
    blocked_reason: "time_zone_unconfirmed",
  };
  assert.equal(accountGap(suggested), "time_zone_unconfirmed");
  assert.equal(
    accountNextStep(suggested),
    "Before the first reminder I need to confirm your time zone. I have you in Madrid (UTC+1), where it is 9:42 pm now, Sunday 6 December. Is that right? If it is not, tell me the city you are in.",
  );
});

test("a zone that was set and not confirmed is shown the same way", () => {
  const set = {
    ...ACCOUNT,
    time_zone: "America/Argentina/Buenos_Aires",
    time_zone_confirmed: false,
    local_time_now: "2026-12-06T17:42",
    utc_offset: "-03:00",
  };
  assert.match(
    accountNextStep(set),
    /I have you in Buenos Aires \(UTC−3\), where it is 5:42 pm now/,
  );
});

test("an unconfirmed zone with no suggestion asks for the city", () => {
  const unknown = {
    ...ACCOUNT,
    time_zone: null,
    time_zone_confirmed: false,
    suggested_time_zone: null,
    local_time_now: null,
    utc_offset: null,
  };
  assert.equal(
    accountNextStep(unknown),
    "Before the first reminder I need your time zone. Which city are you in? I will show you the current time there so you can confirm it.",
  );
});

test("after STOP, the next step is START on WhatsApp, which only the person can send", () => {
  const stopped = {
    ...ACCOUNT,
    state: "stopped",
    can_create: false,
    blocked_reason: "stopped",
  };
  assert.equal(accountGap(stopped), "stopped");
  assert.equal(
    accountNextStep(stopped),
    "Reminders are turned off for the WhatsApp number ending in 4756, because STOP was sent from it. Reply START in that WhatsApp chat to turn them back on. I cannot turn them on from here.",
  );
  assert.match(
    accountNextStep({ ...stopped, phone_last4: null }),
    /turned off for your WhatsApp, because STOP/,
  );
});

test("a used-up month says when new reminders can be set, and does not sell", () => {
  const used = {
    ...ACCOUNT,
    usage: { month: "2026-12", created: 20, included: 20 },
    can_create: false,
    blocked_reason: "monthly_limit",
  };
  assert.equal(accountGap(used), "monthly_limit");
  assert.equal(
    accountNextStep(used),
    "This month's 20 free reminders are used (20 of 20). New ones can be set from 1 January; the ones already set will still arrive. A larger allowance is coming.",
  );
  assert.doesNotMatch(accountNextStep(used), /upgrade|buy|plan|price|\$/i);
  assert.equal(
    accountNextStep({ ...used, usage: null }),
    "This month's free reminders are used. New ones can be set next month; the ones already set will still arrive. A larger allowance is coming.",
  );
});

test("a paused service and a switched-off one each get their own sentence", () => {
  assert.equal(
    accountNextStep({ ...ACCOUNT, blocked_reason: "service_paused" }),
    "Reminders are paused on our side for the moment, so new ones cannot be set. The ones you already set are kept. Try again later.",
  );
  assert.equal(
    accountNextStep({ ...ACCOUNT, blocked_reason: "reminders_disabled" }),
    "Reminders are switched off for now, so none can be set or sent. Nothing is wrong with your account. Try again later.",
  );
});

test("gaps are closed in the order a person can close them", () => {
  // Switched off comes before anything the person could do.
  assert.equal(
    accountGap({ ...UNLINKED, blocked_reason: "reminders_disabled" }),
    "reminders_disabled",
  );
  // The number before the zone.
  assert.equal(
    accountGap({ ...UNLINKED, blocked_reason: "time_zone_unconfirmed" }),
    "not_linked",
  );
  // STOP before the zone.
  assert.equal(
    accountGap({
      ...ACCOUNT,
      state: "stopped",
      time_zone_confirmed: false,
      blocked_reason: "time_zone_unconfirmed",
    }),
    "stopped",
  );
  // The zone before the month's allowance.
  assert.equal(
    accountGap({
      ...ACCOUNT,
      time_zone_confirmed: false,
      blocked_reason: "monthly_limit",
    }),
    "time_zone_unconfirmed",
  );
  // Facts this server cannot read are no reason to say all is well.
  assert.equal(accountGap({}), "not_linked");
});

test("every gap has words, with or without the account's facts", () => {
  for (const gap of [
    "reminders_disabled",
    "not_linked",
    "stopped",
    "time_zone_unconfirmed",
    "monthly_limit",
    "service_paused",
  ]) {
    assert.ok(gapWords(gap).length > 40, gap);
    assert.doesNotMatch(gapWords(gap), /undefined|null|NaN/, gap);
  }
});

test("every code in the wire contract has a plain sentence", () => {
  const contract = [
    "not_linked",
    "time_zone_unconfirmed",
    "stopped",
    "too_many_pending",
    "not_pending",
    "reminder_not_found",
    "invalid_time_zone",
    "confirmation_required",
    "invalid_due_local",
    "due_too_soon",
    "due_too_far",
    "invalid_text",
    "invalid_repeat",
    "monthly_limit",
    "service_paused",
    "reminders_disabled",
  ];
  assert.deepEqual(Object.keys(REFUSALS).sort(), [...contract].sort());
  for (const code of contract) {
    const sentence = refusalSentence(code);
    assert.ok(sentence.length > 40, code);
    assert.match(sentence, /^[A-Z].*\.$/s, code);
    // A sentence, not the code said again.
    assert.ok(!sentence.includes(code), code);
  }
  for (const code of ACCOUNT_REFUSALS) assert.ok(code in REFUSALS, code);
});

test("a refusal is read from the API's error, and only a code this server knows", () => {
  const typed = (code) =>
    new CalypsoApiError(409, `Request failed with status 409: ${code}`, {
      code,
    });
  assert.equal(refusalFor(typed("not_pending")), REFUSALS.not_pending);
  assert.equal(refusalFor(typed("something_new")), undefined);
  assert.equal(refusalFor(typed("constructor")), undefined);
  assert.equal(refusalFor(new CalypsoApiError(500, "boom")), undefined);
  assert.equal(refusalFor(new Error("not_pending")), undefined);
  assert.equal(refusalSentence(undefined), undefined);
});

test("the time until a reminder is said in its two largest units", () => {
  assert.equal(plainIn(580_680), "in 6 days 17 hours");
  assert.equal(plainIn(583_200), "in 6 days 18 hours");
  assert.equal(plainIn(0), "in less than a minute");
  assert.equal(plainIn(59), "in less than a minute");
  assert.equal(plainIn(60), "in 1 minute");
  assert.equal(plainIn(2700), "in 45 minutes");
  assert.equal(plainIn(3600), "in 1 hour");
  assert.equal(plainIn(3660), "in 1 hour 1 minute");
  assert.equal(plainIn(58_680), "in 16 hours 18 minutes");
  assert.equal(plainIn(86_400), "in 1 day");
  assert.equal(plainIn(90_000), "in 1 day 1 hour");
  assert.equal(plainIn(13 * 86_400 + 7200), "in 13 days 2 hours");
  assert.equal(plainIn(14 * 86_400 + 7200), "in 14 days");
  assert.equal(plainIn(365 * 86_400), "in 365 days");
});

test("a time that is not a count of seconds ahead is given no words", () => {
  for (const value of [null, undefined, -1, Number.NaN, "3600", {}]) {
    assert.equal(plainIn(value), undefined);
  }
});

test("a wall-clock time is said as a day and a time", () => {
  assert.equal(
    plainMoment("2026-12-11T09:00"),
    "Friday 11 December 2026 at 9:00 am",
  );
  assert.equal(
    plainMoment("2027-01-01T00:05"),
    "Friday 1 January 2027 at 12:05 am",
  );
  assert.equal(plainClock("2026-12-06T15:42"), "3:42 pm");
  assert.equal(plainClock("2026-12-06T12:00"), "12:00 pm");
  assert.equal(plainDay("2026-12-06T15:42"), "Sunday 6 December");
  assert.equal(plainDate("2027-03-01"), "1 March 2027");
  for (const wrong of [
    "2026-12-11T09:00:00Z",
    "2026-02-30T09:00",
    "2026-12-11T24:00",
    "Friday",
    null,
  ]) {
    assert.equal(plainMoment(wrong), undefined, String(wrong));
  }
});

test("an offset and a zone are said the way a person would", () => {
  assert.equal(plainOffset("-05:00"), "UTC−5");
  assert.equal(plainOffset("+05:30"), "UTC+5:30");
  assert.equal(plainOffset("+00:00"), "UTC");
  assert.equal(plainOffset("+13:00"), "UTC+13");
  assert.equal(plainOffset("Z"), undefined);
  assert.equal(plainZone("America/Bogota"), "Bogota");
  assert.equal(plainZone("America/Argentina/Buenos_Aires"), "Buenos Aires");
  assert.equal(plainZone("UTC"), "UTC");
  assert.equal(plainZone(null), undefined);
  assert.equal(
    plainZoneWithOffset("Asia/Kolkata", "+05:30"),
    "Kolkata (UTC+5:30)",
  );
  assert.equal(plainZoneWithOffset("America/Bogota", null), "Bogota");
  assert.equal(plainZoneWithOffset("UTC", "+00:00"), "UTC");
  assert.equal(plainNextMonthStart("2026-12"), "1 January");
  assert.equal(plainNextMonthStart("2026-02"), "1 March");
  assert.equal(plainNextMonthStart("2026-13"), undefined);
});

test("the clock in a zone the person names is read without saving anything", () => {
  const winter = new Date("2026-12-06T20:42:30Z");
  assert.deepEqual(zonePreview("America/Bogota", winter), {
    time_zone: "America/Bogota",
    local_time_now: "2026-12-06T15:42",
    utc_offset: "-05:00",
  });
  assert.deepEqual(zonePreview("Asia/Kolkata", winter), {
    time_zone: "Asia/Kolkata",
    local_time_now: "2026-12-07T02:12",
    utc_offset: "+05:30",
  });
  assert.deepEqual(zonePreview("UTC", winter), {
    time_zone: "UTC",
    local_time_now: "2026-12-06T20:42",
    utc_offset: "+00:00",
  });
  // Midnight is 00, never 24, and the offset follows the clock change.
  assert.deepEqual(
    zonePreview("Europe/Madrid", new Date("2026-07-01T22:05:00Z")),
    {
      time_zone: "Europe/Madrid",
      local_time_now: "2026-07-02T00:05",
      utc_offset: "+02:00",
    },
  );
  // The name comes back as it was given, without the spaces around it.
  assert.equal(
    zonePreview(" America/New_York ", winter).time_zone,
    "America/New_York",
  );
});

test("a name that is not a zone gets no preview", () => {
  for (const wrong of ["Mars/Olympus", "EST", "-05:00", "Bogota", ""]) {
    assert.equal(zonePreview(wrong), undefined, wrong);
  }
});

test("a reminder is passed on field by field, with the seconds as words", () => {
  assert.deepEqual(reminderView({ ...REMINDER, lease_token: "x", uid: "u1" }), {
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
  });
  const repeating = reminderView({
    ...REMINDER,
    repeat: { every: "weekdays", until: null, cursor: 3 },
  });
  assert.deepEqual(repeating.repeat, { every: "weekdays", until: null });
  for (const [failure, expected] of [
    ["missed", /within 24 hours/],
    ["undeliverable", /could not deliver/],
    ["stopped", /turned off with STOP/],
    ["error", /could not be sent/],
  ]) {
    const failed = reminderView({
      ...REMINDER,
      state: "failed",
      in_seconds: null,
      failure,
    });
    assert.match(failed.failure_note, expected);
    assert.equal("in" in failed, false);
  }
});

test("an answer without a reminder is an error, not an empty success", () => {
  assert.equal(reminderOf({ reminder: REMINDER }).id, "abc123");
  for (const wrong of [null, {}, { reminder: null }, { reminder: {} }]) {
    assert.throws(() => reminderOf(wrong), /carried no reminder/);
  }
});
