import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { linkQr, QR_IMAGE_WIDTH_PX } from "../dist/link/LinkQr.js";
import { REMINDERS } from "../dist/preset.js";
import { createRemindersMcpServer } from "../dist/RemindersMcpServer.js";
import { linkWords, validFor } from "../dist/tools/ConnectTool.js";
import { API_BASE, fakeApi, KEY, LINK, UNLINKED } from "./fakeApi.mjs";

let answers;
let restore;

beforeEach(() => {
  ({ answers, restore } = fakeApi());
});

afterEach(() => {
  restore();
});

/** What a phone camera reads from the picture. */
function scan(png) {
  const decoded = PNG.sync.read(png);
  const read = jsQR(
    new Uint8ClampedArray(decoded.data),
    decoded.width,
    decoded.height,
  );
  return { width: decoded.width, height: decoded.height, text: read?.data };
}

test("the picture is a PNG of the given width that reads back to the link", async () => {
  const png = await linkQr(LINK.wa_link);
  assert.deepEqual(
    [...png.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  );
  const read = scan(png);
  assert.equal(read.width, QR_IMAGE_WIDTH_PX);
  assert.equal(read.height, QR_IMAGE_WIDTH_PX);
  assert.equal(read.text, LINK.wa_link);
});

test("the longest prefilled message still reads back at that width", async () => {
  // The Spanish message is the longest of the three, percent-encoded.
  const link = `https://wa.me/17542879136?text=${encodeURIComponent("Activar mis recordatorios (código RM-7K4Q2X)")}`;
  assert.equal(scan(await linkQr(link)).text, link);
});

test("the connect tool hands over the picture first, then the same link in words", async () => {
  answers["GET /reminders/account"] = { body: UNLINKED };
  answers["POST /reminders/account/link"] = { body: LINK };
  const server = createRemindersMcpServer({
    preset: REMINDERS,
    api: { apiKey: KEY, apiBaseUrl: API_BASE },
    packageInfo: { name: "whatsapp-reminders-test", version: "0.0.0-test" },
    principal: "key:test",
    scopes: ["reminders:read", "reminders:write"],
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "link-test", version: "0" });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  const result = await client.callTool({
    name: "reminders-connect",
    arguments: {},
  });
  assert.deepEqual(
    result.content.map((part) => part.type),
    ["image", "text"],
  );
  assert.equal(result.content[0].mimeType, "image/png");
  const read = scan(Buffer.from(result.content[0].data, "base64"));
  const said = JSON.parse(result.content[1].text);
  // The picture and the words carry one and the same link: the API's.
  assert.equal(read.text, LINK.wa_link);
  assert.equal(said.wa_link, LINK.wa_link);
  // The code is in the link and nowhere else: it is never something to read out.
  assert.equal("code" in said, false);
  assert.equal("prefilled_text" in said, false);
  assert.doesNotMatch(said.next_step, /RM-7K4Q2X/);
  await client.close();
});

test("how long the link is good for is said the way a person would", () => {
  assert.equal(validFor(900), "15 minutes");
  assert.equal(validFor(899), "14 minutes");
  assert.equal(validFor(60), "1 minute");
  assert.equal(validFor(59), "59 seconds");
  assert.equal(validFor(1), "1 second");
});

test("the words with a link say the two steps, then only the one that is left", () => {
  const issued = linkWords("issued", 900, "Turn on reminders");
  assert.match(issued, /press send, then tap "Turn on reminders"/);
  assert.match(issued, /good for 15 minutes/);
  assert.match(issued, /do not need to type a phone number or a code/);

  const messaged = linkWords("messaged", 300, "Activar recordatorios");
  assert.match(messaged, /^Your message arrived\./);
  assert.match(messaged, /tap "Activar recordatorios" in the reply/);
  assert.doesNotMatch(messaged, /press send/);
});
