// Starts the built server on a free port and checks what a client meets:
// health, the sign-in challenge, discovery, 405, and then, with a project
// key and the Calypso API faked from the wire contract, a first minute:
// the tools, status, the link as a picture, and a reminder set.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { HttpConfig } from "@calypsohq/elephant-mcp-server/kit";
import { REMINDERS } from "../dist/preset.js";
import { composeRemindersServer, PRODUCT } from "../dist/server.js";

const API = "https://api.smoke.test/v1";
const config = HttpConfig.fromEnv(
  {
    REMINDERS_TOKEN_ENC_KEY: randomBytes(32).toString("base64"),
    CALYPSO_API_BASE_URL: API,
  },
  PRODUCT,
);

// The reminders API, faked: this script calls nothing outside this machine.
const ACCOUNT = {
  state: "unlinked",
  linked: false,
  phone_last4: null,
  locale: "en",
  time_zone: null,
  time_zone_confirmed: false,
  suggested_time_zone: null,
  suggestion_source: null,
  local_time_now: null,
  utc_offset: null,
  usage: { month: "2026-12", created: 0, included: 20 },
  can_create: false,
  blocked_reason: "not_linked",
};
const WA_LINK =
  "https://wa.me/17542879136?text=Turn%20on%20my%20reminders%20%28code%20RM-7K4Q2X%29";
const FAKE = {
  "GET /v1/reminders/account": { status: 200, body: ACCOUNT },
  "POST /v1/reminders/account/link": {
    status: 200,
    body: {
      code: "RM-7K4Q2X",
      prefilled_text: "Turn on my reminders (code RM-7K4Q2X)",
      wa_link: WA_LINK,
      expires_at: "2026-12-06T21:10:00Z",
      valid_for_seconds: 900,
      state: "issued",
    },
  },
  "POST /v1/reminders": {
    status: 201,
    body: {
      reminder: {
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
      },
      usage: { month: "2026-12", created: 1, included: 20 },
    },
  },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const target = new URL(String(url));
  if (target.origin !== new URL(API).origin) return realFetch(url, init);
  const answer = FAKE[`${init.method} ${target.pathname}`] ?? {
    status: 404,
    body: { error: { code: "not_found", message: "No such route." } },
  };
  return new Response(JSON.stringify(answer.body), {
    status: answer.status,
    headers: { "content-type": "application/json" },
  });
};

const quiet = console.log;
console.log = () => {};
const node = composeRemindersServer(config, {
  name: "smoke",
  version: "0.0.0-smoke",
}).createNodeServer();
await new Promise((resolve) => node.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${node.address().port}`;
const say = (line) => quiet(`ok   ${line}`);

let nextId = 0;
/** One JSON-RPC call to the endpoint as a project-key caller. */
async function rpc(method, params = {}) {
  nextId += 1;
  const response = await realFetch(`${base}${REMINDERS.path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      authorization: "Bearer sk-0123456789abcdef0123",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId, method, params }),
  });
  assert.equal(response.status, 200, `${method} answered ${response.status}`);
  const raw = await response.text();
  // Streamable HTTP answers as JSON or as one server-sent event.
  const payload = raw.trimStart().startsWith("{")
    ? raw
    : (raw
        .split("\n")
        .find((line) => line.startsWith("data:"))
        ?.slice(5) ?? "");
  const message = JSON.parse(payload);
  assert.equal(message.error, undefined, JSON.stringify(message.error));
  return message.result;
}

const callTool = async (name, args = {}) => {
  const result = await rpc("tools/call", { name, arguments: args });
  assert.notEqual(result.isError, true, `${name} failed`);
  const text = result.content.find((part) => part.type === "text").text;
  return { content: result.content, json: JSON.parse(text) };
};

try {
  assert.equal((await realFetch(`${base}/healthz`)).status, 200);
  say("health check");

  const refused = await realFetch(`${base}${REMINDERS.path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.equal(refused.status, 401);
  const challenge = refused.headers.get("www-authenticate") ?? "";
  const metadataUrl = /resource_metadata="([^"]+)"/.exec(challenge)?.[1];
  assert.ok(metadataUrl, "the 401 names the resource metadata");
  say(`401 challenge → ${metadataUrl}`);

  const metadata = await (
    await realFetch(`${base}${new URL(metadataUrl).pathname}`)
  ).json();
  assert.equal(metadata.resource, `${config.publicBaseUrl}/reminders/mcp`);
  assert.deepEqual(metadata.scopes_supported, [
    "reminders:read",
    "reminders:write",
  ]);
  say(`discovery: ${metadata.resource} · ${metadata.scopes_supported}`);

  assert.equal((await realFetch(`${base}${REMINDERS.path}`)).status, 405);
  say("GET on the endpoint answers 405");

  const hello = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "smoke", version: "0" },
  });
  assert.equal(hello.serverInfo.name, "whatsapp-reminders");
  assert.match(hello.instructions, /Start with reminders-status/);
  say(`initialize: ${hello.serverInfo.name} ${hello.serverInfo.version}`);

  const { tools } = await rpc("tools/list");
  assert.deepEqual(
    tools.map((tool) => tool.name),
    REMINDERS.toolNames(),
  );
  say(`tools/list: ${tools.length} tools`);

  const status = await callTool("reminders-status");
  assert.equal(status.json.linked, false);
  assert.match(status.json.next_step, /^No WhatsApp number is linked yet/);
  say("reminders-status: not linked, with the next step");

  const link = await callTool("reminders-connect");
  assert.deepEqual(
    link.content.map((part) => part.type),
    ["image", "text"],
  );
  assert.equal(link.json.wa_link, WA_LINK);
  assert.equal(link.json.valid_for_seconds, 900);
  say("reminders-connect: a QR image, the link and 900 seconds");

  const made = await callTool("reminders-create", {
    text: "Call Ana about the quote",
    due_local: "2026-12-11T09:00",
  });
  assert.equal(made.json.created, true);
  assert.equal(made.json.in, "in 6 days 17 hours");
  say(`reminders-create: ${made.json.id}, ${made.json.in}`);

  quiet(`ok   tools = ${REMINDERS.toolNames().join(", ")}\n\nsmoke passed.`);
} finally {
  console.log = quiet;
  globalThis.fetch = realFetch;
  await new Promise((resolve) => node.close(resolve));
}
