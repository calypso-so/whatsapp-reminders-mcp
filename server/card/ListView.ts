import { fill, firstRunLocale } from "../src/firstRun/FirstRunCopy.js";
import type { FirstRunLocale } from "../src/firstRun/FirstRunPayload.js";
import { LIST_COPY } from "../src/listCard/ListCopy.js";
import { type FaceRow, listFace } from "../src/listCard/ListFace.js";
import type { ListPayload } from "../src/listCard/ListPayload.js";
import type { FaceMeter } from "../src/planCard/PlanFace.js";
import type { PlanPress } from "../src/planCard/PlanPayload.js";

const el = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const made = document.createElement(tag);
  made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
}

/**
 * What the page asks of whoever holds it: pass a message on, the device's
 * zone, and a word to the server when a button of the plan is pressed.
 */
export type ListDoor = {
  say(text: string): void;
  zone(): string | undefined;
  pressed(press: PlanPress): void;
};

/**
 * The list card's page. It draws the face worked out from the payload and
 * reports presses; a press on Change or Cancel is passed on as the person's
 * own words, and the card changes nothing by itself.
 */
export class ListView {
  private payload: ListPayload | null = null;
  private locale: FirstRunLocale = "en";
  private showAll = false;
  /** The row whose Change and Cancel are on show. */
  private openRow: string | undefined;
  /** What "Which plan fits me?" sends, as the meter on show words it. */
  private askPlan: string | undefined;

  constructor(
    private readonly door: ListDoor,
    private readonly now: () => number,
  ) {
    el("more").addEventListener("click", () => {
      this.showAll = true;
      this.again();
    });
    el("whichPlan").addEventListener("click", () => {
      if (!this.askPlan) return;
      this.door.pressed("which_plan");
      this.door.say(this.askPlan);
    });
    el("other").addEventListener("click", () => {
      if (!this.payload) return;
      const { say } = LIST_COPY[this.locale];
      this.door.say(
        this.payload.show === "upcoming" ? say.recent : say.upcoming,
      );
    });
  }

  show(payload: ListPayload | null): void {
    this.payload = payload;
    this.again();
  }

  setLocale(raw: string | undefined): void {
    if (!raw) return;
    this.locale = firstRunLocale(raw);
    this.again();
  }

  /** Draws the same list again: the clock has moved. */
  again(): void {
    const { payload } = this;
    el("card").hidden = !payload;
    if (!payload) return;
    const copy = LIST_COPY[this.locale];
    const face = listFace(
      payload,
      this.now(),
      this.locale,
      this.door.zone(),
      this.showAll,
    );
    document.documentElement.lang = face.locale;
    el("product").textContent = copy.product;
    el("chipText").textContent = face.chip;
    el("chipText").hidden = !face.chip;
    this.meter(face.meter);

    const hero = el("next");
    hero.hidden = !face.next;
    hero.replaceChildren();
    if (face.next) hero.append(...this.hero(face.next, copy.next));

    const list = el("list");
    list.replaceChildren();
    for (const section of face.sections) {
      list.append(make("h2", "day", section.label));
      for (const row of section.rows) list.append(this.row(row));
    }
    list.hidden = face.sections.length === 0;

    const more = el("more");
    more.hidden = face.more === 0;
    more.textContent = fill(copy.more, { n: String(face.more) });
    const notListed = el("notListed");
    notListed.hidden = face.notListed === 0 || face.more > 0;
    notListed.textContent = fill(copy.notListed, { n: String(face.notListed) });

    el("empty").hidden = !face.empty;
    el("emptyTitle").textContent = face.empty?.title ?? "";
    el("emptyBody").textContent = face.empty?.body ?? "";

    el("zone").textContent = [face.zone, copy.arrive]
      .filter(Boolean)
      .join(" · ");
    el("other").textContent =
      face.show === "upcoming" ? copy.seeRecent : copy.seeUpcoming;
  }

  /** The month's reminders: a line, a bar and, once few are left, what to do. */
  private meter(meter: FaceMeter | undefined): void {
    el("meter").hidden = !meter;
    this.askPlan = meter?.ask?.say;
    if (!meter) return;
    el("meter").classList.toggle("is-low", meter.low);
    el("meterLine").textContent = `${meter.label} · ${meter.value}`;
    el("meterFill").style.width = `${Math.round(meter.share * 100)}%`;
    el("meterNote").hidden = !meter.note;
    el("meterNote").textContent = meter.note ?? "";
    el("whichPlan").hidden = !meter.ask;
    el("whichPlan").textContent = meter.ask?.label ?? "";
  }

  /** The next reminder, on top: its words first, then when, then how long. */
  private hero(row: FaceRow, label: string): HTMLElement[] {
    const top = make("div", "next-top");
    top.append(make("span", "eyebrow", label));
    if (row.soon) {
      const soon = make("span", "soon");
      soon.append(make("i", ""), make("span", "", row.soon));
      top.append(soon);
    }
    const words = make("b", "next-text", row.text);
    const when = make(
      "p",
      "next-when",
      row.repeat ? `${row.when} · ${row.repeat}` : row.when,
    );
    return [top, words, when, ...this.actions(row, true)];
  }

  private row(row: FaceRow): HTMLElement {
    const item = make("div", "row");
    const line = make(row.open ? "button" : "div", "line");
    if (line instanceof HTMLButtonElement) {
      line.type = "button";
      line.setAttribute("aria-expanded", String(this.openRow === row.id));
      line.setAttribute(
        "aria-label",
        fill(LIST_COPY[this.locale].rowMenu, { text: row.text }),
      );
      line.addEventListener("click", () => {
        this.openRow = this.openRow === row.id ? undefined : row.id;
        this.again();
      });
    }
    line.append(make("span", "time", row.time));
    const words = make("span", "words");
    words.append(make("span", "text", row.text));
    if (row.repeat) words.append(make("span", "repeat", row.repeat));
    line.append(words);
    if (row.soon) line.append(make("span", "soon-small", row.soon));
    // Three dots say the row opens; a word would be read as part of it.
    if (row.open) {
      const dots = make("span", "dots", "⋯");
      dots.setAttribute("aria-hidden", "true");
      line.append(dots);
    }
    if (row.status) {
      line.append(
        make("span", `status ${row.look ? `is-${row.look}` : ""}`, row.status),
      );
    }
    item.append(line);
    if (row.open && this.openRow === row.id) {
      item.append(...this.actions(row, false));
    }
    return item;
  }

  /** Change and Cancel, which ask the assistant in the person's own words. */
  private actions(row: FaceRow, always: boolean): HTMLElement[] {
    if (!row.open) return [];
    const copy = LIST_COPY[this.locale];
    const bar = make("div", always ? "acts acts-next" : "acts");
    const button = (label: string, line: string) => {
      const made = make("button", "act", label);
      made.type = "button";
      made.addEventListener("click", () => {
        this.door.say(fill(line, { text: row.text, when: row.when }));
      });
      return made;
    };
    bar.append(
      button(copy.change, copy.say.change),
      button(copy.cancel, copy.say.cancel),
    );
    return [bar];
  }
}
