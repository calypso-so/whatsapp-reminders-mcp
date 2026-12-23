import { readListPayload } from "../src/listCard/ListPayload.js";
import { ListHost } from "./ListHost.js";
import { ListView } from "./ListView.js";

/**
 * The list card, put together: the host link and the page. The page shows
 * what the result it was drawn for carries, and asks for nothing more.
 */

/** How often the countdowns on the card are drawn again. */
const CLOCK_EVERY_MS = 30_000;

const host = new ListHost();
const view = new ListView(
  { say: (text) => void host.say(text), zone: () => host.zone() },
  () => Date.now(),
);

host.onDelivered = (result) => view.show(readListPayload(result));
host.onLocale = (locale) => view.setLocale(locale);
setInterval(() => view.again(), CLOCK_EVERY_MS);

host.open().catch(() => {
  // No host answered: the card was opened outside one. Nothing to show.
  view.show(null);
});
