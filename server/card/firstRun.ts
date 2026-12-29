import { FirstRunController } from "../src/firstRun/FirstRunController.js";
import { readFirstRunPayload } from "../src/firstRun/FirstRunPayload.js";
import { readPlanPayload } from "../src/planCard/PlanPayload.js";
import { FirstRunHost } from "./FirstRunHost.js";
import { FirstRunView } from "./FirstRunView.js";
import { PlanView } from "./PlanView.js";

/**
 * The first-run card, put together: the host link, the behaviour and the
 * page. The behaviour decides; the page shows and reports presses.
 *
 * The page also draws the plan faces: a reminder asked for with none left
 * this month is answered on this page, with how the plan stands.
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

const plans = PlanView.through(host.plan);

host.onDelivered = (result) => {
  const plan = readPlanPayload(result);
  plans.show(plan);
  controller.show(plan ? null : readFirstRunPayload(result));
};
host.onLocale = (locale) => {
  controller.setLocale(locale);
  plans.setLocale(locale);
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) controller.pause();
  else controller.resume();
});
setInterval(() => view.again(), CLOCK_EVERY_MS);

host.open().catch(() => {
  // No host answered: the card was opened outside one. Nothing to show.
  plans.show(null);
  controller.show(null);
});
