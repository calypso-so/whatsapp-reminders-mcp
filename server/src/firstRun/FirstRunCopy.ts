import type { FirstRunLocale } from "./FirstRunPayload.js";

/**
 * Every word on the first-run card, in the three languages reminders speak.
 *
 * One rule: nobody "connects" anything. The person sends one message so we
 * know their number, so the words are send, message and your number, and
 * never connect, link, pair or code (`tests/first-run.test.mjs` holds every
 * line to it).
 */
export type FirstRunCopy = {
  readonly product: string;
  readonly today: string;
  readonly tomorrow: string;
  /** "{city} time. It's {clock} there now." */
  readonly zoneLine: string;
  readonly change: string;
  readonly zoneLabel: string;
  readonly reassure: string;
  readonly chip: {
    readonly send: string;
    readonly waiting: string;
    readonly oneTap: string;
    readonly zone: string;
    readonly set: string;
    readonly passed: string;
    readonly ready: string;
    readonly off: string;
  };
  readonly send: {
    readonly title: string;
    readonly body: string;
    readonly button: string;
    /** With no reminder kept: the same step, asked for by itself. */
    readonly titleAlone: string;
    readonly bodyAlone: string;
  };
  /** How a reminder comes back, by the API's `every`. */
  readonly every: Readonly<Record<string, string>>;
  readonly waiting: {
    readonly title: string;
    readonly body: string;
    /** The same step on a second screen: the phone comes to the card. */
    readonly titleSecondScreen: string;
    readonly bodySecondScreen: string;
    readonly again: string;
    readonly camera: string;
    readonly onThisComputer: string;
    readonly codeLabel: string;
  };
  readonly oneTap: {
    readonly title: string;
    /** "In WhatsApp, tap "{button}"." */
    readonly body: string;
    readonly yes: string;
  };
  readonly zone: {
    readonly title: string;
    readonly body: string;
    readonly button: string;
  };
  readonly set: {
    readonly title: string;
    /** "{when}, on the number ending in {last4}." */
    readonly body: string;
    readonly bodyNoNumber: string;
  };
  readonly passed: { readonly title: string; readonly body: string };
  readonly ready: {
    readonly title: string;
    readonly body: string;
    readonly bodyNoNumber: string;
  };
  readonly off: { readonly title: string; readonly body: string };
  readonly note: {
    readonly stillHere: string;
    readonly notMe: string;
    readonly timePassed: string;
    readonly failed: string;
  };
  readonly busy: string;
  /** What the conversation is told once the reminder is set. */
  readonly told: string;
};

const EN: FirstRunCopy = {
  product: "Remind Me on WhatsApp",
  today: "Today",
  tomorrow: "Tomorrow",
  zoneLine: "{city} time. It's {clock} there now.",
  change: "Change",
  zoneLabel: "Your time zone",
  reassure: "That message is all we see. We never read your chats.",
  chip: {
    send: "One message to go",
    waiting: "Waiting for your message",
    oneTap: "Message received",
    zone: "One thing left",
    set: "Set",
    passed: "Time passed",
    ready: "On",
    off: "Off",
  },
  send: {
    title: "Where should we send it?",
    body: "Send us one WhatsApp message, already written, so we know your number.",
    button: "Send the message",
    titleAlone: "Reminders on your WhatsApp",
    bodyAlone:
      "Reminders arrive on your own WhatsApp. Send us one message, already written, so we know your number.",
  },
  every: {
    daily: "every day",
    weekdays: "every weekday",
    weekly: "every week",
    monthly: "every month",
    yearly: "every year",
  },
  waiting: {
    title: "Press send in WhatsApp",
    body: "The message is written for you. This updates by itself.",
    titleSecondScreen: "Now, on your phone",
    bodySecondScreen:
      "Point its camera at the square, then press send in WhatsApp. This updates by itself.",
    again: "Open WhatsApp again",
    camera: "Use your phone's camera app.",
    onThisComputer: "WhatsApp is on this computer",
    codeLabel: "Opens WhatsApp on your phone with the message written",
  },
  oneTap: {
    title: "One tap left",
    body: 'In WhatsApp, tap "{button}".',
    yes: "Yes, remind me here",
  },
  zone: {
    title: "Is this your time?",
    body: "Your reminder arrives on that clock.",
    button: "Yes, set it",
  },
  set: {
    title: "You'll get it on WhatsApp",
    body: "{when}, on the number ending in {last4}.",
    bodyNoNumber: "{when}, on your WhatsApp.",
  },
  passed: {
    title: "Your number is in",
    body: "This reminder's time went by first, so it was not sent. Ask for it again with a new time.",
  },
  ready: {
    title: "Reminders are on",
    body: "They arrive on the WhatsApp ending in {last4}. Tell me what and when.",
    bodyNoNumber: "They arrive on your WhatsApp. Tell me what and when.",
  },
  off: {
    title: "Reminders are off",
    body: "Reply START in the WhatsApp chat with Remind Me to turn them back on.",
  },
  note: {
    stillHere: "Still here. Send the message whenever you're ready.",
    notMe: "That number said no. Send the message from your own phone.",
    timePassed: "Its time has passed. Ask for it again with a new time.",
    failed: "That did not go through. Try again.",
  },
  busy: "One moment…",
  told: "The user's WhatsApp number is now known to Remind Me and their reminder is set. Do not set it again.",
};

const ES: FirstRunCopy = {
  product: "Remind Me on WhatsApp",
  today: "Hoy",
  tomorrow: "Mañana",
  zoneLine: "Hora de {city}. Allí son las {clock}.",
  change: "Cambiar",
  zoneLabel: "Tu zona horaria",
  reassure: "Ese mensaje es todo lo que vemos. Nunca leemos tus chats.",
  chip: {
    send: "Falta un mensaje",
    waiting: "Esperando tu mensaje",
    oneTap: "Mensaje recibido",
    zone: "Falta una cosa",
    set: "Programado",
    passed: "Hora pasada",
    ready: "Activo",
    off: "Desactivado",
  },
  send: {
    title: "¿A dónde te lo enviamos?",
    body: "Envíanos un mensaje de WhatsApp, ya escrito, para saber tu número.",
    button: "Enviar el mensaje",
    titleAlone: "Recordatorios en tu WhatsApp",
    bodyAlone:
      "Los recordatorios llegan a tu propio WhatsApp. Envíanos un mensaje, ya escrito, para saber tu número.",
  },
  every: {
    daily: "todos los días",
    weekdays: "de lunes a viernes",
    weekly: "cada semana",
    monthly: "cada mes",
    yearly: "cada año",
  },
  waiting: {
    title: "Pulsa enviar en WhatsApp",
    body: "El mensaje ya está escrito. Esto se actualiza solo.",
    titleSecondScreen: "Ahora, en tu teléfono",
    bodySecondScreen:
      "Apunta su cámara al cuadro y pulsa enviar en WhatsApp. Esto se actualiza solo.",
    again: "Abrir WhatsApp otra vez",
    camera: "Usa la cámara de tu teléfono.",
    onThisComputer: "WhatsApp está en este ordenador",
    codeLabel: "Abre WhatsApp en tu teléfono con el mensaje escrito",
  },
  oneTap: {
    title: "Falta un toque",
    body: 'En WhatsApp, toca "{button}".',
    yes: "Sí, a este número",
  },
  zone: {
    title: "¿Es esta tu hora?",
    body: "Tu recordatorio llega con ese reloj.",
    button: "Sí, programarlo",
  },
  set: {
    title: "Te llegará por WhatsApp",
    body: "{when}, al número que termina en {last4}.",
    bodyNoNumber: "{when}, a tu WhatsApp.",
  },
  passed: {
    title: "Ya tenemos tu número",
    body: "La hora de este recordatorio pasó antes, así que no se envió. Pídelo de nuevo con otra hora.",
  },
  ready: {
    title: "Los recordatorios están activos",
    body: "Llegan al WhatsApp que termina en {last4}. Dime qué y cuándo.",
    bodyNoNumber: "Llegan a tu WhatsApp. Dime qué y cuándo.",
  },
  off: {
    title: "Los recordatorios están desactivados",
    body: "Responde START en el chat de WhatsApp con Remind Me para activarlos de nuevo.",
  },
  note: {
    stillHere: "Seguimos aquí. Envía el mensaje cuando quieras.",
    notMe: "Ese número dijo que no. Envía el mensaje desde tu propio teléfono.",
    timePassed: "Su hora ya pasó. Pídelo de nuevo con otra hora.",
    failed: "No se pudo. Inténtalo de nuevo.",
  },
  busy: "Un momento…",
  told: EN.told,
};

const PT: FirstRunCopy = {
  product: "Remind Me on WhatsApp",
  today: "Hoje",
  tomorrow: "Amanhã",
  zoneLine: "Horário de {city}. Lá são {clock} agora.",
  change: "Alterar",
  zoneLabel: "Seu fuso horário",
  reassure: "Essa mensagem é tudo o que vemos. Nunca lemos suas conversas.",
  chip: {
    send: "Falta uma mensagem",
    waiting: "Aguardando sua mensagem",
    oneTap: "Mensagem recebida",
    zone: "Falta uma coisa",
    set: "Agendado",
    passed: "Horário passou",
    ready: "Ativo",
    off: "Desativado",
  },
  send: {
    title: "Para onde enviamos?",
    body: "Envie uma mensagem de WhatsApp, já escrita, para sabermos seu número.",
    button: "Enviar a mensagem",
    titleAlone: "Lembretes no seu WhatsApp",
    bodyAlone:
      "Os lembretes chegam no seu próprio WhatsApp. Envie uma mensagem, já escrita, para sabermos seu número.",
  },
  every: {
    daily: "todos os dias",
    weekdays: "de segunda a sexta",
    weekly: "toda semana",
    monthly: "todo mês",
    yearly: "todo ano",
  },
  waiting: {
    title: "Toque em enviar no WhatsApp",
    body: "A mensagem já está escrita. Isto se atualiza sozinho.",
    titleSecondScreen: "Agora, no seu celular",
    bodySecondScreen:
      "Aponte a câmera para o quadrado e toque em enviar no WhatsApp. Isto se atualiza sozinho.",
    again: "Abrir o WhatsApp de novo",
    camera: "Use a câmera do seu celular.",
    onThisComputer: "O WhatsApp está neste computador",
    codeLabel: "Abre o WhatsApp no seu celular com a mensagem escrita",
  },
  oneTap: {
    title: "Falta um toque",
    body: 'No WhatsApp, toque em "{button}".',
    yes: "Sim, neste número",
  },
  zone: {
    title: "Este é o seu horário?",
    body: "Seu lembrete chega por esse relógio.",
    button: "Sim, agendar",
  },
  set: {
    title: "Você vai receber no WhatsApp",
    body: "{when}, no número terminado em {last4}.",
    bodyNoNumber: "{when}, no seu WhatsApp.",
  },
  passed: {
    title: "Já temos seu número",
    body: "O horário deste lembrete passou antes, então ele não foi enviado. Peça de novo com outro horário.",
  },
  ready: {
    title: "Os lembretes estão ativos",
    body: "Eles chegam no WhatsApp terminado em {last4}. Diga o quê e quando.",
    bodyNoNumber: "Eles chegam no seu WhatsApp. Diga o quê e quando.",
  },
  off: {
    title: "Os lembretes estão desativados",
    body: "Responda START na conversa do WhatsApp com o Remind Me para ativar de novo.",
  },
  note: {
    stillHere: "Continuamos aqui. Envie a mensagem quando quiser.",
    notMe:
      "Esse número disse que não. Envie a mensagem do seu próprio celular.",
    timePassed: "O horário já passou. Peça de novo com outro horário.",
    failed: "Não deu certo. Tente de novo.",
  },
  busy: "Um momento…",
  told: EN.told,
};

export const FIRST_RUN_COPY: Readonly<Record<FirstRunLocale, FirstRunCopy>> = {
  en: EN,
  es: ES,
  pt: PT,
};

/** The card's language: the person's own where reminders speak it, else English. */
export function firstRunLocale(raw: string | undefined): FirstRunLocale {
  const short = (raw ?? "").toLowerCase().slice(0, 2);
  return short === "es" || short === "pt" ? short : "en";
}

/** Puts values into a line's `{name}` places. */
export function fill(
  line: string,
  values: Readonly<Record<string, string>>,
): string {
  return line.replace(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? values[name] : whole,
  );
}
