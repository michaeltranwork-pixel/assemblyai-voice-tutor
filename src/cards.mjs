// Plain ESM shared by the browser and the hosted Node function.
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

/**
 * @param {unknown} value
 * @param {string} locale
 */
export function readCard(value, locale) {
  if (!value || typeof value !== "object") return null;
  const record = /** @type {Record<string, unknown>} */ (value);
  for (const key of Object.keys(fields)) {
    const text = record[key];
    if (typeof text !== "string" || !text.trim() || text.length > 240)
      return null;
  }
  const { phrase, meaning, tip } = /** @type {Record<string, string>} */ (
    record
  );
  return { phrase, meaning, tip, locale };
}
