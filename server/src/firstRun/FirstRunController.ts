import { FIRST_RUN_COPY, firstRunLocale } from "./FirstRunCopy.js";
import {
  type FirstRunLink,
  type FirstRunLocale,
  type FirstRunPayload,
  type FirstRunReminder,
  type FirstRunStep,
  readFirstRunPayload,
} from "./FirstRunPayload.js";
import { knownZone, timePassed } from "./FirstRunTimes.js";

/** How often the card looks while a message can still arrive. */
export const WATCH_EVERY_MS = 3_000;
/** A request that vanished this long before its time was answered "Not me". */
const ANSWERED_EARLY_MS = 10_000;
/** How long past the request's time the card still asks the server, before deciding by itself. */
const PAST_THE_END_MS = 30_000;

/** A line under the title that says what just happened. */
export type FirstRunNote = "still_here" | "not_me" | "time_passed" | "failed";

/** Everything the page draws. The page decides nothing. */
export type FirstRunFace = {
  readonly step: FirstRunStep;
  readonly locale: FirstRunLocale;
  readonly reminder?: FirstRunReminder;
  /** The zone on show: the confirmed one, else the one chosen, else the device's. */
  readonly zone?: string;
  readonly zoneConfirmed: boolean;
  readonly last4?: string;
  readonly link?: FirstRunLink;
  readonly busy: boolean;
  readonly note?: FirstRunNote;
  /** The code to point a camera at is on show. */
  readonly showCode: boolean;
  readonly onAPhone: boolean;
};

/** What the card asks of its host. `card/FirstRunHost.ts` is the real one. */
export interface FirstRunHost {
  /** The press: confirms the zone shown and returns the message to send. */
  start(args: { time_zone?: string; language: string }): Promise<unknown>;
  /** A look at how far the person has got. */
  watch(args: { reminder_id?: string }): Promise<unknown>;
  /** True when the host opened the link. */
  openLink(url: string): Promise<boolean>;
  /** A word for the assistant, not the person. */
  tell(text: string): void;
  /** The card is on the phone that has WhatsApp. */
  onAPhone(): boolean;
  /** The device's own time zone. */
  zone(): string | undefined;
}

export type FirstRunClock = {
  now(): number;
  /** Calls `then` once after `ms`; the returned function calls it off. */
  after(ms: number, then: () => void): () => void;
};

const LIVE: ReadonlySet<FirstRunStep> = new Set(["waiting", "one_tap"]);

/**
 * The first-run card's behaviour, with no page in it.
 *
 * The person asked for a reminder and has no number with us yet. The card
 * shows the reminder, takes one press, and then watches by itself until the
 * message has arrived and the yes was tapped. It keeps nothing but what the
 * server told it, so a card opened again a day later starts from one read.
 */
export class FirstRunController {
  private payload: FirstRunPayload | null = null;
  private reminder?: FirstRunReminder;
  private link?: FirstRunLink;
  private linkEndsAtMs = 0;
  private zoneChosen?: string;
  private busy = false;
  private note?: FirstRunNote;
  private showCode = false;
  private hidden = false;
  private told = false;
  /** The language the person's app is in, once it said. */
  private appLocale?: FirstRunLocale;
  /** Counts what was shown, so an answer that comes back late is dropped. */
  private shown = 0;
  private callOff?: () => void;

  constructor(
    private readonly host: FirstRunHost,
    private readonly clock: FirstRunClock,
    private readonly draw: (face: FirstRunFace | null) => void,
  ) {}

  /** The result the card was drawn for, or one its own tools returned. */
  show(payload: FirstRunPayload | null): void {
    this.note = undefined;
    this.take(payload);
    this.settle();
  }

  /** The main button. */
  async press(): Promise<void> {
    if (this.busy || !this.payload) return;
    const { step } = this.payload;
    if (step === "send" || step === "zone") return this.start();
    if (!LIVE.has(step)) return;
    // The message is out already: open it again, or get it again.
    if (this.link?.url) {
      await this.open(this.link.url);
      this.render();
      return;
    }
    return this.start();
  }

  /** "WhatsApp is on this computer": open it here, whatever the device. */
  async openHere(): Promise<void> {
    if (this.link?.url) await this.host.openLink(this.link.url);
  }

  /** The person picked another zone before confirming one. */
  chooseZone(zone: string): void {
    if (this.payload?.zoneConfirmed || !knownZone(zone)) return;
    this.zoneChosen = zone;
    this.render();
  }

  /**
   * The app said which language it is in. It wins over the account's, which
   * is English until a first message was written in another.
   */
  setLocale(raw: string | undefined): void {
    if (!raw) return;
    this.appLocale = firstRunLocale(raw);
    this.render();
  }

  /** The card left the screen: it stops asking. */
  pause(): void {
    this.hidden = true;
    this.stopWatching();
  }

  /** The card is back: one look at once, since the tap may have happened meanwhile. */
  resume(): void {
    this.hidden = false;
    if (this.payload && LIVE.has(this.payload.step)) void this.watchNow();
  }

  private async start(): Promise<void> {
    this.busy = true;
    this.note = undefined;
    this.stopWatching();
    this.render();
    const turn = ++this.shown;
    try {
      const next = readFirstRunPayload(
        await this.host.start({
          ...(this.zone() ? { time_zone: this.zone() } : {}),
          language: this.locale(),
        }),
      );
      if (!next) throw new Error("The answer carried nothing to show.");
      if (turn !== this.shown) return;
      this.busy = false;
      this.take(next);
      if (LIVE.has(next.step) && this.link?.url) await this.open(this.link.url);
    } catch {
      if (turn !== this.shown) return;
      this.busy = false;
      this.note = "failed";
    }
    this.settle();
  }

  /** On a phone the link opens WhatsApp; anywhere else the code is the way in. */
  private async open(url: string): Promise<void> {
    if (!this.host.onAPhone()) {
      this.showCode = true;
      return;
    }
    if (!(await this.host.openLink(url))) this.showCode = true;
  }

  private async watchNow(): Promise<void> {
    this.stopWatching();
    const turn = ++this.shown;
    let next: FirstRunPayload | null = null;
    try {
      next = readFirstRunPayload(
        await this.host.watch(
          this.reminder ? { reminder_id: this.reminder.id } : {},
        ),
      );
    } catch {
      // A look that failed is taken again while the message can still arrive.
    }
    if (turn !== this.shown) return;
    if (next) {
      this.watched(next);
      return;
    }
    if (this.clock.now() > this.linkEndsAtMs + PAST_THE_END_MS) {
      this.ranOut();
      return;
    }
    this.settle();
  }

  private watched(next: FirstRunPayload): void {
    const wasLive = this.payload ? LIVE.has(this.payload.step) : false;
    this.note = undefined;
    if (wasLive && next.step === "send") {
      // The request is gone. Well before its time, somebody answered "Not me".
      this.note =
        this.clock.now() < this.linkEndsAtMs - ANSWERED_EARLY_MS
          ? "not_me"
          : "still_here";
    }
    this.take(next);
    this.settle();
  }

  /** Nobody answered and the server could not be asked: back to the start. */
  private ranOut(): void {
    if (!this.payload) return;
    this.note = "still_here";
    this.take({ ...this.payload, step: "send", link: undefined });
    this.settle();
  }

  private take(payload: FirstRunPayload | null): void {
    this.payload = payload;
    if (!payload) {
      this.reminder = undefined;
      this.link = undefined;
      return;
    }
    if (payload.reminder) this.reminder = payload.reminder;
    // The end keeps the reminder it was about; any other step shows what is kept now.
    else if (payload.step !== "set" && payload.step !== "passed") {
      this.reminder = undefined;
    }
    if (LIVE.has(payload.step) && payload.link) {
      // A look returns the seconds only: the link the press gave is kept.
      this.link = {
        ...payload.link,
        url: payload.link.url ?? this.link?.url,
        svg: payload.link.svg ?? this.link?.svg,
      };
      this.linkEndsAtMs = this.clock.now() + payload.link.secondsLeft * 1000;
      if (!this.host.onAPhone()) this.showCode = true;
    } else {
      this.link = undefined;
      this.showCode = false;
    }
    if (payload.step === "set" && !this.told) {
      this.told = true;
      this.host.tell(FIRST_RUN_COPY.en.told);
    }
  }

  /** Draw, and keep looking while there is something to wait for. */
  private settle(): void {
    this.stopWatching();
    this.render();
    if (this.hidden || !this.payload || !LIVE.has(this.payload.step)) return;
    this.callOff = this.clock.after(WATCH_EVERY_MS, () => void this.watchNow());
  }

  private stopWatching(): void {
    this.callOff?.();
    this.callOff = undefined;
  }

  private locale(): FirstRunLocale {
    return this.appLocale ?? this.payload?.locale ?? "en";
  }

  private zone(): string | undefined {
    if (!this.payload) return undefined;
    if (this.payload.zoneConfirmed && this.payload.zone) {
      return this.payload.zone;
    }
    const device = this.host.zone();
    return (
      this.zoneChosen ??
      (knownZone(device) ? device : undefined) ??
      this.payload.zone
    );
  }

  private render(): void {
    const { payload } = this;
    if (!payload) {
      this.draw(null);
      return;
    }
    const zone = this.zone();
    const unsent = payload.step === "send" || payload.step === "zone";
    const late =
      unsent &&
      this.reminder &&
      !this.reminder.every &&
      zone &&
      timePassed(this.reminder.dueLocal, zone, this.clock.now());
    const note = this.note ?? (late ? "time_passed" : undefined);
    this.draw({
      step: payload.step,
      locale: this.locale(),
      zoneConfirmed: payload.zoneConfirmed,
      busy: this.busy,
      showCode: this.showCode,
      onAPhone: this.host.onAPhone(),
      ...(this.reminder ? { reminder: this.reminder } : {}),
      ...(zone ? { zone } : {}),
      ...(payload.last4 ? { last4: payload.last4 } : {}),
      ...(this.link ? { link: this.link } : {}),
      ...(note ? { note } : {}),
    });
  }
}
