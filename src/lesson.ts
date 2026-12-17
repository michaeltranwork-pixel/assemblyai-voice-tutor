export const languages = [
  {
    name: "Spanish",
    locale: "es-ES",
    hello: "¡Hola!",
    flag: "🇪🇸",
  },
  {
    name: "French",
    locale: "fr-FR",
    hello: "Bonjour!",
    flag: "🇫🇷",
  },
  {
    name: "Italian",
    locale: "it-IT",
    hello: "Ciao!",
    flag: "🇮🇹",
  },
  {
    name: "German",
    locale: "de-DE",
    hello: "Hallo!",
    flag: "🇩🇪",
  },
  {
    name: "Portuguese",
    locale: "pt-BR",
    hello: "Olá!",
    flag: "🇧🇷",
  },
];
export type Language = (typeof languages)[number];
export type Card = {
  phrase: string;
  meaning: string;
  tip: string;
  locale: string;
};

export const topics = [
  ["At a café", "A coffee with milk, please."],
  ["Directions", "Where is the train station?"],
  ["Meeting people", "Nice to meet you!"],
  ["Dining out", "Could I see the menu?"],
  ["Shopping", "How much does this cost?"],
  ["Conversation", "Could you speak more slowly?"],
];

const examples: Record<string, string[][]> = {
  "es-ES": [
    [
      "Un café con leche, por favor.",
      "Stress the last syllable of café and the first of leche.",
    ],
    [
      "¿Dónde está la estación de tren?",
      "Let the stress land on the final syllable of estación.",
    ],
    ["¡Mucho gusto!", "The ch in mucho sounds like the ch in cheese."],
    [
      "¿Me trae la carta, por favor?",
      "La carta means the menu in a restaurant in Spain.",
    ],
    [
      "¿Cuánto cuesta esto?",
      "Keep the two vowels in cues together in one beat.",
    ],
    ["¿Puede hablar más despacio?", "The h in hablar is silent."],
  ],
  "fr-FR": [
    [
      "Un café au lait, s’il vous plaît.",
      "Au sounds like the o in go, without the glide.",
    ],
    ["Où est la gare ?", "Où sounds like oo in food."],
    [
      "Ravi de vous rencontrer !",
      "Use ravie for a feminine speaker. It sounds the same.",
    ],
    ["Je pourrais voir la carte ?", "Pronounce the final t sound in carte."],
    ["Ça coûte combien ?", "Ç sounds like an s."],
    [
      "Vous pouvez parler plus lentement ?",
      "The last t in lentement is silent.",
    ],
  ],
  "it-IT": [
    [
      "Un caffè con latte, per favore.",
      "Hold the double f briefly; stress the final è.",
    ],
    ["Dov’è la stazione?", "The z in stazione sounds like ts."],
    ["Piacere!", "The c before e sounds like ch in cheese."],
    ["Posso vedere il menù?", "The accent marks the stressed final syllable."],
    ["Quanto costa questo?", "Qu starts with a kw sound."],
    ["Può parlare più lentamente?", "Può is one syllable."],
  ],
  "de-DE": [
    [
      "Einen Kaffee mit Milch, bitte.",
      "Keep the ch in Milch soft, like the start of huge.",
    ],
    ["Wo ist der Bahnhof?", "The w in wo sounds like an English v."],
    ["Freut mich!", "Eu in freut sounds like oy in boy."],
    ["Könnte ich die Speisekarte sehen?", "Start Speise with a shp sound."],
    ["Wie viel kostet das?", "Wie and viel share a long ee sound."],
    ["Könnten Sie langsamer sprechen?", "Use Sie to address someone politely."],
  ],
  "pt-BR": [
    ["Um café com leite, por favor.", "Stress the final é in café."],
    ["Onde fica a estação de trem?", "The ending ão is nasal."],
    ["Muito prazer!", "Stress the last syllable of prazer."],
    ["Posso ver o cardápio?", "Stress dá in cardápio."],
    ["Quanto custa isso?", "The double s in isso sounds like s in sun."],
    ["Você pode falar mais devagar?", "Stress the final syllable of devagar."],
  ],
};
export function example(language: Language, index: number): Card {
  const [phrase, tip] = examples[language.locale][index];
  return { phrase, meaning: topics[index][1], tip, locale: language.locale };
}

export const fields = {
  phrase: {
    type: "string",
    description:
      "The natural target phrase in standard spelling, under 160 characters.",
  },
  meaning: {
    type: "string",
    description: "Plain English meaning, under 160 characters.",
  },
  tip: {
    type: "string",
    description:
      "One practical sound, stress or register tip in English, under 200 characters.",
  },
};

export function readCard(value: unknown, locale: string): Card | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    const text = record[key];
    if (typeof text !== "string" || !text.trim() || text.length > 240)
      return null;
  }
  const { phrase, meaning, tip } = record as Record<string, string>;
  return { phrase, meaning, tip, locale };
}

export function isFiller(text: string) {
  return /^(?:(?:m+h+m*|uh|um+|h+m+|okay|yeah)[\s,.!?]*)+$/i.test(text.trim());
}

export class TurnStats {
  turns = 0;
  interruptions = 0;
  samples: number[] = [];
  percentile(p: number) {
    return [...this.samples].sort((a, b) => a - b)[
      Math.ceil(this.samples.length * p) - 1
    ];
  }
}
