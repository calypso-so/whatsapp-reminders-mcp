import {
  LIST_KEY,
  type ListPayload,
  type ListRow,
  readListPayload,
} from "../../src/listCard/ListPayload.js";
import { readPlanPayload } from "../../src/planCard/PlanPayload.js";
import { ListView } from "../ListView.js";
import { PlanStandIn } from "./plan-standin.js";

/**
 * The list card with a stand-in for the host, to look at in a browser. Never
 * shipped: `npm run card:preview` builds it into dist/preview/.
 *
 * The address says what to show:
 *   ?show=upcoming|recent   which list
 *   &n=0..20                how many reminders
 *   &lang=es|pt             the app's language
 *   &theme=dark
 *   &plan=healthy|low|limit|limit_paid|moved|nothing   how the month stands
 *
 * Above the card, a picker changes how the month stands for the answers
 * that follow, and three buttons ask what a person would: for the list,
 * about the plan, and for a reminder (answered with the plan only when none
 * are left).
 */

const asked = new URLSearchParams(location.search);
const ask = (name: string) => asked.get(name) ?? undefined;
if (ask("theme") === "dark") document.documentElement.dataset.theme = "dark";
document.body.style.cssText = "max-width:560px;margin:24px auto;padding:0 12px";

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const show = ask("show") === "recent" ? "recent" : "upcoming";
const count = Number(ask("n") ?? 7);
const MINUTE = 60_000;

/** The wall clock of an instant on this device, as the API writes it. */
function local(ms: number): string {
  const at = new Date(ms);
  const two = (value: number) => String(value).padStart(2, "0");
  return `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;
}

const SAMPLES: [string, number, string?][] = [
  ["Tell my dad to pick me up", 8, undefined],
  ["Take the laundry out", 135, undefined],
  ["Call mom", 60 * 20, "daily"],
  ["Dentist, bring the x-rays", 60 * 25, undefined],
  ["Send the weekly report", 60 * 68, "weekly"],
  ["Pay the rent", 60 * 24 * 6, "monthly"],
  [
    "Renew the car insurance before it lapses and ask about the new rate",
    60 * 24 * 9,
    undefined,
  ],
  ["Water the plants", 60 * 24 * 10, "weekly"],
  ["Book flights for March", 60 * 24 * 12, undefined],
  ["Anna's birthday", 60 * 24 * 40, "yearly"],
];
const ENDED = ["sent", "sent", "cancelled", "failed", "sent"];

const now = Date.now();
const rows: ListRow[] = Array.from({ length: count }, (_, index) => {
  const [text, minutes, every] = SAMPLES[index % SAMPLES.length];
  const at =
    show === "upcoming"
      ? now + minutes * MINUTE
      : now - (index + 1) * 60 * 9 * MINUTE;
  const state = show === "upcoming" ? "scheduled" : ENDED[index % ENDED.length];
  return {
    id: `r${index}`,
    text,
    dueLocal: local(at),
    state,
    done: state === "sent" && index % 2 === 0,
    ...(show === "upcoming" ? { dueAtMs: at } : {}),
    ...(every ? { every } : {}),
  };
});
const payload: ListPayload = {
  v: 1,
  show,
  zone,
  total: show === "upcoming" ? count + Number(ask("extra") ?? 0) : rows.length,
  rows,
};

/** What a press did, where it can be seen: the console and the tab's title. */
const log = (line: string) => {
  console.log(line);
  document.title = line;
};

const standIn = new PlanStandIn(ask("plan"), log);
const view = new ListView(
  {
    say: (text) => log(`said: ${text}`),
    zone: () => zone,
    pressed: (press) => log(`pressed: ${press}`),
  },
  () => Date.now(),
);

/** Hands a result to the page the way the card's own script does. */
function deliver(result: unknown): void {
  const plan = readPlanPayload(result);
  standIn.view.show(plan);
  view.show(plan ? null : readListPayload(result));
}

/** The list as the server answers it: the plan where none are left, else the rows and the meter. */
function list(): void {
  deliver(
    standIn.onHold
      ? standIn.result()
      : { _meta: { [LIST_KEY]: { ...payload, meter: standIn.meter() } } },
  );
}

standIn.controls({
  "Show the list": list,
  "Ask about the plan": () => deliver(standIn.result()),
  "Ask for a reminder": () => {
    const answer = standIn.asked();
    if (answer) deliver(answer);
    else log("There is room: the reminder would be set, with no plan card.");
  },
});
view.setLocale(ask("lang"));
standIn.view.setLocale(ask("lang"));
list();
