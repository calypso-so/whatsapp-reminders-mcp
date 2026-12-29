import { readListPayload } from "../src/listCard/ListPayload.js";
import { readPlanPayload } from "../src/planCard/PlanPayload.js";
import { ListHost } from "./ListHost.js";
import { ListView } from "./ListView.js";
import { PlanView } from "./PlanView.js";

/**
 * The list card, put together: the host link and the page's two sets of
 * faces. The list shows the reminders by day; the plan faces show how the
 * month stands (on hold at the limit, which plan fits, on again). A result
 * carries one or the other, and the page shows what the result it was drawn
 * for carries.
 */

/** How often the countdowns on the card are drawn again. */
const CLOCK_EVERY_MS = 30_000;

const host = new ListHost();
const view = new ListView(
  {
    say: (text) => void host.say(text),
    zone: () => host.zone(),
    // A press is told to the server, and never waited on.
    pressed: (press) =>
      void host.plan.watch({ was: "list", pressed: press }).catch(() => {}),
  },
  () => Date.now(),
);
const plans = PlanView.through(host.plan);

host.onDelivered = (result) => {
  const plan = readPlanPayload(result);
  plans.show(plan);
  view.show(plan ? null : readListPayload(result));
};
host.onLocale = (locale) => {
  view.setLocale(locale);
  plans.setLocale(locale);
};
setInterval(() => view.again(), CLOCK_EVERY_MS);

host.open().catch(() => {
  // No host answered: the card was opened outside one. Nothing to show.
  plans.show(null);
  view.show(null);
});
