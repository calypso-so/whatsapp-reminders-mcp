import { FirstRunController } from "../src/firstRun/FirstRunController.js";
import { readFirstRunPayload } from "../src/firstRun/FirstRunPayload.js";
import { FirstRunHost } from "./FirstRunHost.js";
import { FirstRunView } from "./FirstRunView.js";

/**
 * The first-run card, put together: the host link, the behaviour and the
 * page. The behaviour decides; the page shows and reports presses.
 */

/** How often the clock on the card is drawn again. */
const CLOCK_EVERY_MS = 30_000;

const host = new FirstRunHost();
const controller: FirstRunController = new FirstRunController(
  host,
  {
    now: () => Date.now(),
    after: (ms, then) => {
      const timer = setTimeout(then, ms);
      return () => clearTimeout(timer);
    },
  },
  (face) => view.draw(face),
);
const view: FirstRunView = new FirstRunView(controller, () => Date.now());

host.onDelivered = (result) => controller.show(readFirstRunPayload(result));
host.onLocale = (locale) => controller.setLocale(locale);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) controller.pause();
  else controller.resume();
});
setInterval(() => view.again(), CLOCK_EVERY_MS);

host.open().catch(() => {
  // No host answered: the card was opened outside one. Nothing to show.
  controller.show(null);
});
