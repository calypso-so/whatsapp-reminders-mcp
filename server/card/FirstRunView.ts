import type {
  FirstRunController,
  FirstRunFace,
} from "../src/firstRun/FirstRunController.js";
import {
  FIRST_RUN_COPY,
  type FirstRunCopy,
  fill,
} from "../src/firstRun/FirstRunCopy.js";
import type { FirstRunStep } from "../src/firstRun/FirstRunPayload.js";
import {
  clockNow,
  whenWords,
  zoneCity,
} from "../src/firstRun/FirstRunTimes.js";

const el = <T extends HTMLElement = HTMLElement>(id: string): T =>
  document.getElementById(id) as T;

/** The chip's colour by step: waiting is busy, the end is good. */
const CHIP_LOOK: Readonly<Record<FirstRunStep, string>> = {
  send: "",
  zone: "",
  waiting: "is-busy",
  one_tap: "is-busy",
  set: "is-ok",
  ready: "is-ok",
  passed: "is-off",
  off: "is-off",
};

/** The steps where the person is about to send, or has sent, the message. */
const NUMBER_STEPS: ReadonlySet<FirstRunStep> = new Set([
  "send",
  "waiting",
  "one_tap",
]);

/**
 * The first-run card's page. It draws the face it is handed and reports
 * presses; what the card does is the controller's to decide.
 */
export class FirstRunView {
  private face: FirstRunFace | null = null;
  private zonesListed = false;
  private choosing = false;
  private codeShown = "";

  constructor(
    private readonly controller: FirstRunController,
    private readonly now: () => number,
  ) {
    el("main").addEventListener("click", () => void this.controller.press());
    el("here").addEventListener("click", () => {
      void this.controller.openHere();
    });
    el("change").addEventListener("click", () => {
      this.choosing = !this.choosing;
      this.again();
    });
    el<HTMLSelectElement>("zones").addEventListener("change", (event) => {
      this.choosing = false;
      this.controller.chooseZone((event.target as HTMLSelectElement).value);
    });
  }

  draw(face: FirstRunFace | null): void {
    this.face = face;
    this.again();
  }

  /** Draws the same face again: the clock on it has moved. */
  again(): void {
    const { face } = this;
    el("card").hidden = !face;
    if (!face) return;
    const copy = FIRST_RUN_COPY[face.locale];
    document.documentElement.lang = face.locale;
    el("product").textContent = copy.product;

    const chip = el("chip");
    chip.className = `chip ${CHIP_LOOK[face.step]}`;
    el("chipText").textContent = FirstRunView.chip(face.step, copy);

    this.reminder(face, copy);
    const { title, body } = this.words(face, copy);
    el("title").textContent = title;
    el("body").textContent = body;

    const note = el("note");
    note.textContent = face.note ? FirstRunView.note(face, copy) : "";
    note.hidden = !face.note;
    note.classList.toggle("is-problem", face.note === "failed");

    this.actions(face, copy);
    el("reassure").textContent = copy.reassure;
    el("reassure").hidden = !NUMBER_STEPS.has(face.step);
  }

  private reminder(face: FirstRunFace, copy: FirstRunCopy): void {
    const box = el("reminder");
    box.hidden = !face.reminder;
    const zone = face.zone;
    if (face.reminder) {
      el("what").textContent = face.reminder.text;
      const when = zone
        ? whenWords(face.reminder.dueLocal, zone, this.now(), face.locale, copy)
        : face.reminder.dueLocal.replace("T", " ");
      const every = face.reminder.every
        ? copy.every[face.reminder.every]
        : undefined;
      el("when").textContent = every ? `${when} · ${every}` : when;
    }
    // The zone is on show while it still matters: before and during the step.
    const asking = face.step === "send" || face.step === "zone";
    const showing = Boolean(zone) && (asking || NUMBER_STEPS.has(face.step));
    el("zoneRow").hidden = !showing;
    if (!zone || !showing) return;
    el("zoneLine").textContent = fill(copy.zoneLine, {
      city: zoneCity(zone),
      clock: clockNow(zone, this.now(), face.locale),
    });
    const canChange = asking && !face.zoneConfirmed && !face.busy;
    const change = el("change");
    change.hidden = !canChange;
    change.textContent = copy.change;
    const zones = el<HTMLSelectElement>("zones");
    zones.hidden = !(canChange && this.choosing);
    zones.setAttribute("aria-label", copy.zoneLabel);
    if (!zones.hidden) this.listZones(zones, zone);
  }

  /** Every zone the device knows, listed once, with the one on show picked. */
  private listZones(zones: HTMLSelectElement, current: string): void {
    if (!this.zonesListed) {
      const known = (
        Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
      ).supportedValuesOf?.("timeZone") ?? [current];
      for (const zone of known.includes(current)
        ? known
        : [current, ...known]) {
        const option = document.createElement("option");
        option.value = zone;
        option.textContent = zone.replace(/_/g, " ");
        zones.append(option);
      }
      this.zonesListed = true;
    }
    zones.value = current;
  }

  private words(
    face: FirstRunFace,
    copy: FirstRunCopy,
  ): { title: string; body: string } {
    const last4 = face.last4 ?? "";
    switch (face.step) {
      case "send":
        return face.reminder
          ? { title: copy.send.title, body: copy.send.body }
          : { title: copy.send.titleAlone, body: copy.send.bodyAlone };
      case "waiting":
        // On a second screen the phone has to come to the card first.
        return face.showCode && !face.onAPhone
          ? {
              title: copy.waiting.titleSecondScreen,
              body: copy.waiting.bodySecondScreen,
            }
          : { title: copy.waiting.title, body: copy.waiting.body };
      case "one_tap":
        return {
          title: copy.oneTap.title,
          body: fill(copy.oneTap.body, { button: copy.oneTap.yes }),
        };
      case "zone":
        return { title: copy.zone.title, body: copy.zone.body };
      case "set": {
        const when =
          face.reminder && face.zone
            ? whenWords(
                face.reminder.dueLocal,
                face.zone,
                this.now(),
                face.locale,
                copy,
              )
            : "";
        return {
          title: copy.set.title,
          body: fill(last4 ? copy.set.body : copy.set.bodyNoNumber, {
            when,
            last4,
          }),
        };
      }
      case "passed":
        return { title: copy.passed.title, body: copy.passed.body };
      case "ready":
        return {
          title: copy.ready.title,
          body: fill(last4 ? copy.ready.body : copy.ready.bodyNoNumber, {
            last4,
          }),
        };
      case "off":
        return { title: copy.off.title, body: copy.off.body };
    }
  }

  private actions(face: FirstRunFace, copy: FirstRunCopy): void {
    const main = el<HTMLButtonElement>("main");
    const live = face.step === "waiting" || face.step === "one_tap";
    const label =
      face.step === "send"
        ? copy.send.button
        : face.step === "zone"
          ? copy.zone.button
          : live && face.onAPhone
            ? copy.waiting.again
            : "";
    main.textContent = label;
    main.hidden = !label || face.busy;
    // Once the message is out the button only opens it again.
    main.classList.toggle("primary", !live);
    el("busy").hidden = !face.busy;
    // With no button and nothing in progress the row takes no room.
    el("actions").hidden = main.hidden && !face.busy;
    el("busyText").textContent = copy.busy;

    // The code is for a second screen; on the phone itself the link is shown to copy.
    // Once the message has arrived there is nothing left to point a camera at.
    const sending = face.step === "waiting" && face.showCode;
    const svg = sending ? face.link?.svg : undefined;
    const code = el("code");
    code.hidden = !svg || face.onAPhone;
    if (svg && svg !== this.codeShown) {
      // Shown as a picture: nothing inside the drawing can run.
      el<HTMLImageElement>("codeImage").src =
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      this.codeShown = svg;
    }
    el<HTMLImageElement>("codeImage").alt = copy.waiting.codeLabel;
    el("camera").textContent = copy.waiting.camera;
    el("here").textContent = copy.waiting.onThisComputer;
    const typed = el("typed");
    const url = sending && face.onAPhone ? face.link?.url : "";
    typed.hidden = !url;
    typed.textContent = url ?? "";
  }

  private static chip(step: FirstRunStep, copy: FirstRunCopy): string {
    const { chip } = copy;
    return step === "one_tap" ? chip.oneTap : chip[step];
  }

  private static note(face: FirstRunFace, copy: FirstRunCopy): string {
    switch (face.note) {
      case "still_here":
        return copy.note.stillHere;
      case "not_me":
        return copy.note.notMe;
      case "time_passed":
        return copy.note.timePassed;
      case "failed":
        return copy.note.failed;
      default:
        return "";
    }
  }
}
