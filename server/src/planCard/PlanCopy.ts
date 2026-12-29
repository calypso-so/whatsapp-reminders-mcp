import type { FirstRunLocale } from "../firstRun/FirstRunPayload.js";

/**
 * Every word of the plan faces and of the meter on the list card, in the
 * three languages reminders speak.
 *
 * Numbers arrive already written for the viewer's language ("1,500",
 * "1.500"), so a line only places them in its `{name}` places. `say` holds
 * what a press sends as the person's own next message: the card changes
 * nothing by itself, it asks the assistant in the person's words.
 */
export type PlanCopy = {
  /** The meter's line on the list card: "Reminders this month · 6 of 10". */
  readonly meter: {
    readonly label: string;
    /** "{used} of {allowed}" */
    readonly usedOf: string;
    /** "{n} reminders left this month. …" */
    readonly low: string;
    readonly lowOne: string;
    readonly whichPlan: string;
  };
  /** Every reminder of the month is used. */
  readonly hold: {
    readonly chip: string;
    readonly title: string;
    /** "All {allowed} are used. …" */
    readonly text: string;
    readonly repeats: string;
    readonly resets: string;
    readonly lead: string;
    readonly continue: string;
    readonly compare: string;
    readonly back: string;
    /** Said under the plan when the card keeps the reminder asked for. */
    readonly kept: string;
  };
  /** One plan, as a row. */
  readonly plan: {
    /** "{n} reminders a month" */
    readonly line: string;
    /** "{price}/mo" */
    readonly price: string;
    readonly fits: string;
    readonly yours: string;
    readonly small: string;
  };
  /** Which plan fits what the person has set. */
  readonly fit: {
    /** "{plan} plan" */
    readonly chip: string;
    /** The chip of the plan nobody pays for. */
    readonly chipFree: string;
    /** "About {n} reminders a month" */
    readonly title: string;
    /** "… your {repeats} repeats alone send {sends} times a month." */
    readonly text: string;
    readonly textOne: string;
    readonly textNoRepeats: string;
    /** With nothing set, how the month stands is said instead. */
    readonly noneTitle: string;
    /** "{used} of {allowed} are used so far. …" */
    readonly noneText: string;
    readonly includes: string;
    readonly used: string;
    /** "Choose {plan} in Calypso" */
    readonly choose: string;
    readonly seePlans: string;
  };
  /** There is room again. */
  readonly again: {
    readonly chip: string;
    readonly title: string;
    /** "You're on {plan} now: {allowed} reminders a month." */
    readonly onPlan: string;
    /** "You have {allowed} reminders this month." */
    readonly same: string;
    readonly set: string;
    readonly see: string;
  };
  /** How the kept reminder's repeat is said: "{every}, until {until}". */
  readonly until: string;
  readonly say: {
    readonly whichPlan: string;
    /** `{text}` and `{when}` are the kept reminder's own. */
    readonly setIt: string;
    /** The same for one that repeats: `{repeat}` says how. */
    readonly setItRepeat: string;
  };
};

const EN: PlanCopy = {
  meter: {
    label: "Reminders this month",
    usedOf: "{used} of {allowed}",
    low: "{n} reminders left this month. A repeat counts each time it sends.",
    lowOne: "1 reminder left this month. A repeat counts each time it sends.",
    whichPlan: "Which plan fits me?",
  },
  hold: {
    chip: "On hold",
    title: "This month's reminders are used",
    text: "All {allowed} are used. What you already set once still arrives.",
    repeats: "Repeats waiting",
    resets: "Starts again by itself",
    lead: "Keep them coming",
    continue: "Continue in Calypso",
    compare: "Compare all plans",
    back: "Back",
    kept: "Your reminder is kept here. Set it with one tap once there is room.",
  },
  plan: {
    line: "{n} reminders a month",
    price: "{price}/mo",
    fits: "Fits you",
    yours: "Your plan",
    small: "too small",
  },
  fit: {
    chip: "{plan} plan",
    chipFree: "Free plan",
    title: "About {n} reminders a month",
    text: "Going by what you have set: your {repeats} repeats alone send {sends} times a month.",
    textOne:
      "Going by what you have set: your repeat alone sends {sends} times a month.",
    textNoRepeats: "Going by what you have set for the next 30 days.",
    noneTitle: "Your reminders this month",
    noneText:
      "{used} of {allowed} are used so far. A repeat counts each time it sends.",
    includes: "Your plan includes",
    used: "Used this month",
    choose: "Choose {plan} in Calypso",
    seePlans: "See the plans in Calypso",
  },
  again: {
    chip: "On again",
    title: "Your reminders are on again",
    onPlan: "You're on {plan} now: {allowed} reminders a month.",
    same: "You have {allowed} reminders this month.",
    set: "Set it now",
    see: "See my reminders",
  },
  until: "{every}, until {until}",
  say: {
    whichPlan: "Which Remind Me plan fits me?",
    setIt: "Set my reminder “{text}” for {when}.",
    setItRepeat: "Set my reminder “{text}” for {when} ({repeat}).",
  },
};

const ES: PlanCopy = {
  meter: {
    label: "Recordatorios este mes",
    usedOf: "{used} de {allowed}",
    low: "Quedan {n} recordatorios este mes. Uno que se repite cuenta cada vez que se envía.",
    lowOne:
      "Queda 1 recordatorio este mes. Uno que se repite cuenta cada vez que se envía.",
    whichPlan: "¿Qué plan me conviene?",
  },
  hold: {
    chip: "En pausa",
    title: "Ya usaste los recordatorios de este mes",
    text: "Usaste los {allowed}. Los que ya programaste para una sola vez llegan igual.",
    repeats: "Repeticiones en espera",
    resets: "Vuelve a empezar solo",
    lead: "Que sigan llegando",
    continue: "Continuar en Calypso",
    compare: "Comparar todos los planes",
    back: "Volver",
    kept: "Tu recordatorio queda guardado aquí. Prográmalo con un toque cuando haya lugar.",
  },
  plan: {
    line: "{n} recordatorios al mes",
    price: "{price}/mes",
    fits: "Te conviene",
    yours: "Tu plan",
    small: "se queda corto",
  },
  fit: {
    chip: "Plan {plan}",
    chipFree: "Plan gratis",
    title: "Unos {n} recordatorios al mes",
    text: "Según lo que tienes programado: solo tus {repeats} repeticiones se envían {sends} veces al mes.",
    textOne:
      "Según lo que tienes programado: solo tu repetición se envía {sends} veces al mes.",
    textNoRepeats: "Según lo que tienes programado para los próximos 30 días.",
    noneTitle: "Tus recordatorios de este mes",
    noneText:
      "Llevas {used} de {allowed}. Uno que se repite cuenta cada vez que se envía.",
    includes: "Tu plan incluye",
    used: "Usados este mes",
    choose: "Elegir {plan} en Calypso",
    seePlans: "Ver los planes en Calypso",
  },
  again: {
    chip: "Activos de nuevo",
    title: "Tus recordatorios están activos de nuevo",
    onPlan: "Ahora tienes el plan {plan}: {allowed} recordatorios al mes.",
    same: "Tienes {allowed} recordatorios este mes.",
    set: "Programarlo ahora",
    see: "Ver mis recordatorios",
  },
  until: "{every}, hasta {until}",
  say: {
    whichPlan: "¿Qué plan de Remind Me me conviene?",
    setIt: "Programa mi recordatorio “{text}” para {when}.",
    setItRepeat: "Programa mi recordatorio “{text}” para {when} ({repeat}).",
  },
};

const PT: PlanCopy = {
  meter: {
    label: "Lembretes este mês",
    usedOf: "{used} de {allowed}",
    low: "Restam {n} lembretes este mês. Um que se repete conta cada vez que é enviado.",
    lowOne:
      "Resta 1 lembrete este mês. Um que se repete conta cada vez que é enviado.",
    whichPlan: "Qual plano combina comigo?",
  },
  hold: {
    chip: "Em pausa",
    title: "Os lembretes deste mês acabaram",
    text: "Você usou os {allowed}. Os que você já agendou para uma única vez chegam do mesmo jeito.",
    repeats: "Repetições em espera",
    resets: "Recomeça sozinho",
    lead: "Para continuarem chegando",
    continue: "Continuar no Calypso",
    compare: "Comparar todos os planos",
    back: "Voltar",
    kept: "Seu lembrete fica guardado aqui. Agende com um toque quando houver espaço.",
  },
  plan: {
    line: "{n} lembretes por mês",
    price: "{price}/mês",
    fits: "Combina com você",
    yours: "Seu plano",
    small: "pequeno demais",
  },
  fit: {
    chip: "Plano {plan}",
    chipFree: "Plano grátis",
    title: "Cerca de {n} lembretes por mês",
    text: "Pelo que você tem agendado: só as suas {repeats} repetições são enviadas {sends} vezes por mês.",
    textOne:
      "Pelo que você tem agendado: só a sua repetição é enviada {sends} vezes por mês.",
    textNoRepeats: "Pelo que você tem agendado para os próximos 30 dias.",
    noneTitle: "Seus lembretes deste mês",
    noneText:
      "Você usou {used} de {allowed}. Um que se repete conta cada vez que é enviado.",
    includes: "Seu plano inclui",
    used: "Usados este mês",
    choose: "Escolher {plan} no Calypso",
    seePlans: "Ver os planos no Calypso",
  },
  again: {
    chip: "Ativos de novo",
    title: "Seus lembretes estão ativos de novo",
    onPlan: "Agora você está no plano {plan}: {allowed} lembretes por mês.",
    same: "Você tem {allowed} lembretes este mês.",
    set: "Agendar agora",
    see: "Ver meus lembretes",
  },
  until: "{every}, até {until}",
  say: {
    whichPlan: "Qual plano do Remind Me combina comigo?",
    setIt: "Agende meu lembrete “{text}” para {when}.",
    setItRepeat: "Agende meu lembrete “{text}” para {when} ({repeat}).",
  },
};

export const PLAN_COPY: Readonly<Record<FirstRunLocale, PlanCopy>> = {
  en: EN,
  es: ES,
  pt: PT,
};
