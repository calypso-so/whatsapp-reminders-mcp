// The Calypso reminders API (`/v1/reminders/*`), faked from the wire
// contract's shapes. A test swaps in the answer it needs by "METHOD /path".

export const API_BASE = "https://api.example.test/v1";
export const KEY = "sk-0123456789abcdef0123";

/** `GET /v1/reminders/account` for an account that is ready. */
export const ACCOUNT = {
  state: "active",
  linked: true,
  phone_last4: "4756",
  locale: "en",
  time_zone: "America/Bogota",
  time_zone_confirmed: true,
  suggested_time_zone: null,
  suggestion_source: null,
  local_time_now: "2026-12-06T15:42",
  utc_offset: "-05:00",
  usage: { month: "2026-12", created: 3, included: 20 },
  can_create: true,
  blocked_reason: null,
};

/** The same account before a number is linked. */
export const UNLINKED = {
  ...ACCOUNT,
  state: "unlinked",
  linked: false,
  phone_last4: null,
  time_zone: null,
  time_zone_confirmed: false,
  local_time_now: null,
  utc_offset: null,
  can_create: false,
  blocked_reason: "not_linked",
};

/** `POST /v1/reminders/account/link`. */
export const LINK = {
  code: "RM-7K4Q2X",
  prefilled_text: "Turn on my reminders (code RM-7K4Q2X)",
  wa_link:
    "https://wa.me/17542879136?text=Turn%20on%20my%20reminders%20%28code%20RM-7K4Q2X%29",
  expires_at: "2026-12-06T21:10:00Z",
  valid_for_seconds: 900,
  state: "issued",
};

/** One Reminder object. */
export const REMINDER = {
  id: "abc123",
  text: "Call Ana about the quote",
  state: "scheduled",
  due_local: "2026-12-11T09:00",
  due_utc: "2026-12-11T14:00:00Z",
  time_zone: "America/Bogota",
  repeat: null,
  in_seconds: 580_680,
  sent_at: null,
  acknowledged: false,
  failure: null,
};

/** The house public error envelope. */
export const refusal = (status, code, message = "Refused.") => ({
  status,
  body: { error: { code, message, details: {} } },
});

/**
 * Replaces `fetch` with the fake. `answers` maps "METHOD /path" to
 * `{ status?, body }`, or to a function of the call that returns one;
 * `calls` records every request the tools made.
 */
export function fakeApi() {
  const answers = {};
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
    const call = {
      method: init.method,
      path: pathname.replace("/v1", ""),
      query: Object.fromEntries(searchParams),
      authorization: init.headers.Authorization,
      ...(init.body === undefined ? {} : { body: JSON.parse(init.body) }),
      ...(init.headers["Idempotency-Key"]
        ? { idempotencyKey: init.headers["Idempotency-Key"] }
        : {}),
    };
    calls.push(call);
    const found = answers[`${call.method} ${call.path}`];
    const answer = (typeof found === "function" ? found(call) : found) ?? {
      status: 200,
      body: {},
    };
    return new Response(JSON.stringify(answer.body), {
      status: answer.status ?? 200,
      headers: { "content-type": "application/json" },
    });
  };
  return {
    answers,
    calls,
    restore: () => {
      globalThis.fetch = realFetch;
    },
  };
}
