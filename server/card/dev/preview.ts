import {
  FirstRunController,
  type FirstRunHost,
} from "../../src/firstRun/FirstRunController.js";
import {
  FIRST_RUN_KEY,
  type FirstRunPayload,
  type FirstRunStep,
} from "../../src/firstRun/FirstRunPayload.js";
import { readPlanPayload } from "../../src/planCard/PlanPayload.js";
import { FirstRunView } from "../FirstRunView.js";
import { PlanStandIn } from "./plan-standin.js";

/**
 * The card with a stand-in for the host, to look at in a browser. Never
 * shipped: `npm run card:preview` builds it into dist/preview/.
 *
 * The address says what to show:
 *   ?step=send|zone|waiting|one_tap|set|passed|ready|off   where it opens
 *   &phone=1        as on the phone that has WhatsApp
 *   &lang=es|pt     the app's language
 *   &theme=dark
 *   &alone=1        with no reminder kept
 *   &end=set|not_me|passed   how the wait ends (default set)
 *   &when=2026-12-24T09:00   the reminder's time
 *   &plan=limit|limit_paid   a reminder asked for with none left this month:
 *                            the plan faces, on this page
 */

declare const __SAMPLE_LINK__: string;
declare const __SAMPLE_CODE__: string;

const asked = new URLSearchParams(location.search);
const ask = (name: string) => asked.get(name) ?? undefined;
const phone = ask("phone") === "1";
const end = ask("end") ?? "set";
if (ask("theme") === "dark") document.documentElement.dataset.theme = "dark";
document.body.style.cssText = "max-width:720px;margin:24px auto;padding:0 12px";

const reminder = {
  id: "preview-1",
  text: "Call mom",
  dueLocal: ask("when") ?? "2030-01-01T09:00",
};

function payload(step: FirstRunStep, extra = {}): FirstRunPayload {
  const known = step === "set" || step === "ready" || step === "zone";
  return {
    v: 1,
    step,
    locale: "en",
    zoneConfirmed: step === "set" || step === "ready" || step === "passed",
    ...(ask("alone") === "1" || step === "ready" ? {} : { reminder }),
    ...(known || step === "passed" ? { last4: "4780" } : {}),
    ...(step === "waiting" || step === "one_tap"
      ? { link: { secondsLeft: 900 } }
      : {}),
    ...extra,
  };
}

const result = (found: FirstRunPayload) => ({
  _meta: { [FIRST_RUN_KEY]: found },
});
const later = <T>(value: T, ms = 600) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

/** What the stand-in server answers each look, in order. */
const LOOKS: Record<string, FirstRunStep[]> = {
  set: ["waiting", "waiting", "one_tap", "one_tap", "set"],
  not_me: ["waiting", "one_tap", "send"],
  passed: ["waiting", "one_tap", "passed"],
};
let looks = 0;

const host: FirstRunHost = {
  start: () =>
    later(
      result(
        payload("waiting", {
          zoneConfirmed: true,
          link: {
            secondsLeft: 900,
            url: __SAMPLE_LINK__,
            svg: __SAMPLE_CODE__,
          },
        }),
      ),
    ),
  watch: () => {
    const steps = LOOKS[end] ?? LOOKS.set;
    const step = steps[Math.min(looks, steps.length - 1)];
    looks += 1;
    return later(result(payload(step)), 200);
  },
  openLink: async (url) => {
    console.log("open", url);
    return ask("opens") !== "0";
  },
  tell: (text) => console.log("told the assistant:", text),
  onAPhone: () => phone,
  zone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
};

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
controller.setLocale(ask("lang"));
const first = (ask("step") ?? "send") as FirstRunStep;
const standIn = new PlanStandIn(ask("plan"), (line) => console.log(line));
standIn.view.setLocale(ask("lang"));
const kept = ask("plan") ? readPlanPayload(standIn.asked()) : null;
if (kept) {
  // The picker says what the card's own look finds next.
  standIn.controls({});
  standIn.view.show(kept);
} else {
  controller.show(
    payload(
      first,
      first === "waiting" || first === "one_tap"
        ? {
            link: {
              secondsLeft: 900,
              url: __SAMPLE_LINK__,
              svg: __SAMPLE_CODE__,
            },
          }
        : {},
    ),
  );
}
