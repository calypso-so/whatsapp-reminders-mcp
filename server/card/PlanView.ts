import {
  type FacePlan,
  type PlanFace,
  planFace,
} from "../src/planCard/PlanFace.js";
import {
  type KeptReminder,
  type PlanPayload,
  type PlanPress,
  type PlanReport,
  type PlanShowing,
  readPlanPayload,
} from "../src/planCard/PlanPayload.js";
import {
  nextPlanStep,
  type PlanStep,
  shouldWatch,
  staleHold,
  WATCH_EVERY_MS,
} from "../src/planCard/PlanRules.js";

/** What the person can press, and the card's one look of its own. */
export type PlanDoor = {
  open(url: string): void;
  say(text: string): void;
  /**
   * How the plan stands now: a tool result, read by the card alone. With it
   * goes what the card was showing and, when a press is why it reads, the
   * button pressed.
   */
  watch(report: PlanReport): Promise<unknown>;
};

/** The door's three ways through a host, as `PlanLink` offers them. */
type Through = {
  open(url: string): Promise<boolean>;
  say(text: string): Promise<void>;
  watch(report: PlanReport): Promise<unknown>;
};

const el = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

function make(tag: string, className: string, text = ""): HTMLElement {
  const made = document.createElement(tag);
  if (className) made.className = className;
  made.textContent = text;
  return made;
}

/**
 * The plan faces: reminders on hold at the limit, which plan fits, and on
 * again. One side says where the month stands; the other holds the one
 * thing to do about it.
 *
 * Everything shown came from the server: with the result the card was drawn
 * for, or with the card's own look while it waits for room. What is drawn
 * is worked out in `planFace`; this only draws it and reports presses. The
 * card chooses no plan and changes nothing: every button opens the plan
 * page or sends the person's next message.
 */
export class PlanView {
  private locale: string | undefined;
  private payload: PlanPayload | null = null;
  private step: PlanStep | null = null;
  private face: PlanFace | null = null;
  /** The paid plans, laid side by side on the person's press. */
  private comparing = false;
  /** The plan the person was on while on hold: said when there is room again. */
  private heldOn: string | null = null;
  /** The reminder asked for with none left, until it is asked for again. */
  private kept: KeptReminder | null = null;
  private leftForPlansAtMs: number | null = null;
  private looking = false;

  constructor(
    private readonly now: () => number,
    private readonly door: PlanDoor,
  ) {
    const logo = document.querySelector<HTMLImageElement>(".brand img");
    if (logo) el<HTMLImageElement>("planLogo").src = logo.src;
    el("planContinue").addEventListener("click", () => this.toPlans());
    el("planChoose").addEventListener("click", () => this.toPlans());
    el("planCompare").addEventListener("click", () => {
      this.pressed("compare");
      this.compare(true);
    });
    el("planBack").addEventListener("click", () => this.compare(false));
    el("planGo").addEventListener("click", () => this.go());
    setInterval(() => this.watch(), WATCH_EVERY_MS);
    // Back from the plan page: look at once, not at the next tick.
    document.addEventListener("visibilitychange", () => this.watch());
  }

  /** The view on a page's own way through its host. */
  static through(link: Through): PlanView {
    const view: PlanView = new PlanView(() => Date.now(), {
      // A link the host would not open is shown, so it can still be copied.
      open: (url) =>
        void link.open(url).then((opened) => {
          if (!opened) view.showLink(url);
        }),
      say: (text) => void link.say(text),
      watch: (report) => link.watch(report),
    });
    return view;
  }

  setLocale(locale: string | undefined): void {
    if (!locale) return;
    this.locale = locale;
    this.draw();
  }

  showLink(url: string): void {
    const shown = el("planLinkShown");
    shown.textContent = url;
    shown.hidden = false;
  }

  /** The standing the card was drawn for; null hides these faces. */
  show(payload: PlanPayload | null): void {
    this.kept = payload?.kept ?? null;
    this.take(payload);
    // A kept result may be old: there may be room again since. Not told
    // what was showing: room found by a card opened again later is no news.
    if (payload && staleHold(payload, this.now())) void this.look(undefined);
  }

  private take(payload: PlanPayload | null): void {
    this.step = payload ? nextPlanStep(this.step, payload) : null;
    this.payload = payload;
    if (payload?.onHold) this.heldOn = payload.planName;
    if (this.step !== "hold") this.comparing = false;
    this.draw();
  }

  /**
   * A press, told to the server for its operators' notes. Never waited on,
   * and what comes back is not drawn: a press changes nothing by itself.
   */
  private pressed(press: PlanPress): void {
    void this.door
      .watch({ was: this.step ?? undefined, pressed: press })
      .catch(() => {});
  }

  /** Leaves for the plan page, and starts looking for room. */
  private toPlans(): void {
    const { payload, face } = this;
    const leaves = face?.offer?.go ?? face?.plans?.go;
    if (!payload || !leaves) return;
    this.pressed(leaves.press);
    this.leftForPlansAtMs = this.now();
    this.door.open(payload.link);
  }

  private compare(on: boolean): void {
    this.comparing = on;
    this.draw();
  }

  /** On again: asks for the kept reminder, or for the list, in the person's words. */
  private go(): void {
    const again = this.face?.again;
    if (!again) return;
    this.pressed(again.press);
    this.door.say(again.say);
    // Asked for once: a second press must not ask for it twice.
    this.kept = null;
    this.draw();
  }

  private watch(): void {
    if (document.visibilityState !== "visible") return;
    if (!shouldWatch(this.step, this.leftForPlansAtMs, this.now())) return;
    void this.look(this.step ?? undefined);
  }

  /** One look. A look that fails changes nothing: the next one may not. */
  private async look(was: PlanShowing | undefined): Promise<void> {
    if (this.looking) return;
    this.looking = true;
    try {
      const payload = readPlanPayload(
        await this.door.watch(was ? { was } : {}),
      );
      if (payload) this.take(payload);
    } catch {
      // Left as it was.
    } finally {
      this.looking = false;
    }
  }

  private draw(): void {
    const { payload, step } = this;
    el("planCard").hidden = !payload || !step;
    if (!payload || !step) {
      this.face = null;
      return;
    }
    const face = planFace(payload, step, {
      locale: this.locale,
      comparing: this.comparing,
      heldOn: this.heldOn,
      kept: this.kept,
    });
    this.face = face;

    el("planProduct").textContent = face.product;
    const chip = el("planChip");
    chip.classList.toggle("is-hold", step === "hold");
    chip.classList.toggle("is-again", step === "again");
    el("planChipText").textContent = face.chip;
    el("planTitle").textContent = face.title;
    el("planSentence").textContent = face.text;

    const facts = el("planFacts");
    facts.replaceChildren(
      ...face.facts.map(([label, value]) => {
        const fact = make("div", "plan-fact");
        fact.append(make("span", "", label), make("b", "plan-value", value));
        return fact;
      }),
    );
    facts.classList.toggle("has-bar", Boolean(face.bar));
    facts.classList.toggle("is-low", Boolean(face.bar?.low));
    const bar = el("planBar");
    bar.hidden = !face.bar;
    bar.classList.toggle("is-low", Boolean(face.bar?.low));
    el("planFill").style.width = `${Math.round((face.bar?.share ?? 0) * 100)}%`;

    const { offer, plans, again } = face;
    el("planHold").hidden = !offer;
    if (offer) {
      el("planLead").textContent = offer.lead;
      el("planOffer").replaceChildren(this.row(offer.plan));
      el("planContinue").textContent = offer.go.label;
      el("planCompare").hidden = !offer.compare;
      el("planCompare").textContent = offer.compare ?? "";
    }
    el("planFit").hidden = !plans;
    if (plans) {
      el("planRows").replaceChildren(...plans.rows.map((one) => this.row(one)));
      el("planChoose").textContent = plans.go.label;
      el("planBack").hidden = !plans.back;
      el("planBack").textContent = plans.back ?? "";
    }
    el("planAgain").hidden = !again;
    if (again) {
      el("planKept").hidden = !again.kept;
      // The person's own words: set as text, never as markup.
      el("planKeptText").textContent = again.kept?.text ?? "";
      el("planKeptWhen").textContent = again.kept?.when ?? "";
      el("planGo").textContent = again.label;
    }
    el("planKeptNoteRow").hidden = !face.keptNote;
    el("planKeptNote").textContent = face.keptNote ?? "";
    el("planStage").hidden = !offer && !plans && !again && !face.keptNote;
  }

  /** One plan, as a row of text: its name, what it holds and what it costs. */
  private row(plan: FacePlan): HTMLElement {
    const row = make("div", plan.small ? "plan-row is-small" : "plan-row");
    const what = make("div", "plan-what");
    const title = make("b", "", plan.title);
    if (plan.mark) {
      title.append(
        make(
          "span",
          plan.mark.yours ? "plan-mark is-yours" : "plan-mark",
          plan.mark.text,
        ),
      );
    }
    what.append(title, make("p", "", plan.line));
    row.append(what, make("div", "plan-price", plan.price));
    return row;
  }
}
