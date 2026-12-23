import type { FirstRunLocale } from "../firstRun/FirstRunPayload.js";

/**
 * Every word on the list card, in the three languages reminders speak.
 *
 * `say` holds what a press sends as the person's own next message: the card
 * changes nothing by itself, it asks the assistant in the person's words.
 */
export type ListCopy = {
  readonly product: string;
  /** "{n} upcoming" */
  readonly upcoming: string;
  readonly upcomingOne: string;
  readonly recent: string;
  readonly next: string;
  readonly today: string;
  readonly tomorrow: string;
  readonly yesterday: string;
  /** How a reminder comes back, by the API's `every`. */
  readonly every: Readonly<Record<string, string>>;
  readonly inTime: {
    readonly now: string;
    /** "in {n} min" */
    readonly minutes: string;
    /** "in {n} h" */
    readonly hours: string;
    /** "in {h} h {m} min" */
    readonly hoursMinutes: string;
  };
  readonly change: string;
  readonly cancel: string;
  /** The label of a row's button, for a screen reader: "Change or cancel {text}". */
  readonly rowMenu: string;
  /** "Show {n} more" */
  readonly more: string;
  /** "{n} more are set and not listed here." */
  readonly notListed: string;
  /** "{city} time" */
  readonly zone: string;
  readonly arrive: string;
  readonly seeRecent: string;
  readonly seeUpcoming: string;
  readonly empty: { readonly title: string; readonly body: string };
  readonly emptyRecent: { readonly title: string; readonly body: string };
  readonly status: {
    readonly done: string;
    readonly sent: string;
    readonly failed: string;
    readonly cancelled: string;
    readonly sending: string;
  };
  /** Shown for a reminder whose words were cleared a month after it ended. */
  readonly noWords: string;
  readonly say: {
    /** `{text}` and `{when}` are the reminder's own. */
    readonly change: string;
    readonly cancel: string;
    readonly recent: string;
    readonly upcoming: string;
  };
};

const EN: ListCopy = {
  product: "Remind Me on WhatsApp",
  upcoming: "{n} upcoming",
  upcomingOne: "1 upcoming",
  recent: "Last 30 days",
  next: "Next",
  today: "Today",
  tomorrow: "Tomorrow",
  yesterday: "Yesterday",
  every: {
    daily: "Every day",
    weekdays: "Weekdays",
    weekly: "Every week",
    monthly: "Every month",
    yearly: "Every year",
  },
  inTime: {
    now: "now",
    minutes: "in {n} min",
    hours: "in {n} h",
    hoursMinutes: "in {h} h {m} min",
  },
  change: "Change",
  cancel: "Cancel",
  rowMenu: "Change or cancel: {text}",
  more: "Show {n} more",
  notListed: "{n} more are set and not listed here.",
  zone: "{city} time",
  arrive: "They arrive on your WhatsApp.",
  seeRecent: "See recent",
  seeUpcoming: "See upcoming",
  empty: {
    title: "Nothing coming up",
    body: "Tell me what and when, like “remind me tomorrow at 9 to call mom”.",
  },
  emptyRecent: {
    title: "Nothing in the last 30 days",
    body: "Reminders that were sent or cancelled show up here.",
  },
  status: {
    done: "Done",
    sent: "Sent",
    failed: "Not sent",
    cancelled: "Cancelled",
    sending: "Sending",
  },
  noWords: "Reminder",
  say: {
    change: "I want to change my reminder “{text}” ({when}).",
    cancel: "Cancel my reminder “{text}” ({when}).",
    recent: "Show my recent reminders.",
    upcoming: "Show my upcoming reminders.",
  },
};

const ES: ListCopy = {
  product: "Remind Me on WhatsApp",
  upcoming: "{n} próximos",
  upcomingOne: "1 próximo",
  recent: "Últimos 30 días",
  next: "Siguiente",
  today: "Hoy",
  tomorrow: "Mañana",
  yesterday: "Ayer",
  every: {
    daily: "Todos los días",
    weekdays: "De lunes a viernes",
    weekly: "Cada semana",
    monthly: "Cada mes",
    yearly: "Cada año",
  },
  inTime: {
    now: "ahora",
    minutes: "en {n} min",
    hours: "en {n} h",
    hoursMinutes: "en {h} h {m} min",
  },
  change: "Cambiar",
  cancel: "Cancelar",
  rowMenu: "Cambiar o cancelar: {text}",
  more: "Ver {n} más",
  notListed: "Hay {n} más programados que no se muestran aquí.",
  zone: "Hora de {city}",
  arrive: "Llegan a tu WhatsApp.",
  seeRecent: "Ver recientes",
  seeUpcoming: "Ver próximos",
  empty: {
    title: "No hay nada programado",
    body: "Dime qué y cuándo, como “recuérdame mañana a las 9 llamar a mamá”.",
  },
  emptyRecent: {
    title: "Nada en los últimos 30 días",
    body: "Aquí aparecen los recordatorios enviados o cancelados.",
  },
  status: {
    done: "Hecho",
    sent: "Enviado",
    failed: "No enviado",
    cancelled: "Cancelado",
    sending: "Enviando",
  },
  noWords: "Recordatorio",
  say: {
    change: "Quiero cambiar mi recordatorio “{text}” ({when}).",
    cancel: "Cancela mi recordatorio “{text}” ({when}).",
    recent: "Muéstrame mis recordatorios recientes.",
    upcoming: "Muéstrame mis próximos recordatorios.",
  },
};

const PT: ListCopy = {
  product: "Remind Me on WhatsApp",
  upcoming: "{n} próximos",
  upcomingOne: "1 próximo",
  recent: "Últimos 30 dias",
  next: "Próximo",
  today: "Hoje",
  tomorrow: "Amanhã",
  yesterday: "Ontem",
  every: {
    daily: "Todos os dias",
    weekdays: "De segunda a sexta",
    weekly: "Toda semana",
    monthly: "Todo mês",
    yearly: "Todo ano",
  },
  inTime: {
    now: "agora",
    minutes: "em {n} min",
    hours: "em {n} h",
    hoursMinutes: "em {h} h {m} min",
  },
  change: "Alterar",
  cancel: "Cancelar",
  rowMenu: "Alterar ou cancelar: {text}",
  more: "Ver mais {n}",
  notListed: "Há mais {n} agendados que não aparecem aqui.",
  zone: "Horário de {city}",
  arrive: "Eles chegam no seu WhatsApp.",
  seeRecent: "Ver recentes",
  seeUpcoming: "Ver próximos",
  empty: {
    title: "Nada agendado",
    body: "Diga o quê e quando, como “me lembre amanhã às 9 de ligar para a mamãe”.",
  },
  emptyRecent: {
    title: "Nada nos últimos 30 dias",
    body: "Os lembretes enviados ou cancelados aparecem aqui.",
  },
  status: {
    done: "Feito",
    sent: "Enviado",
    failed: "Não enviado",
    cancelled: "Cancelado",
    sending: "Enviando",
  },
  noWords: "Lembrete",
  say: {
    change: "Quero alterar meu lembrete “{text}” ({when}).",
    cancel: "Cancele meu lembrete “{text}” ({when}).",
    recent: "Mostre meus lembretes recentes.",
    upcoming: "Mostre meus próximos lembretes.",
  },
};

export const LIST_COPY: Readonly<Record<FirstRunLocale, ListCopy>> = {
  en: EN,
  es: ES,
  pt: PT,
};
