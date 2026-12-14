import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en/translation.json";

export const LANGUAGES = [
  { code: "en", label: "English", flag: "\u{1F1EC}\u{1F1E7}" },
  { code: "it", label: "Italiano", flag: "\u{1F1EE}\u{1F1F9}" },
  { code: "es", label: "Espa\u00f1ol", flag: "\u{1F1EA}\u{1F1F8}" },
  { code: "fr", label: "Fran\u00e7ais", flag: "\u{1F1EB}\u{1F1F7}" },
  { code: "de", label: "Deutsch", flag: "\u{1F1E9}\u{1F1EA}" },
  { code: "pt", label: "Portugu\u00eas", flag: "\u{1F1F5}\u{1F1F9}" },
];

const supportedLanguages = LANGUAGES.map(({ code }) => code);
// English (the default and the fallback) ships in the main bundle. Other
// languages are separate chunks, fetched only when a visitor picks one, so
// most visitors don't download five translations they never see.
const lazyLocales = import.meta.glob(["./locales/*/translation.json", "!./locales/en/translation.json"], { import: "default" });
const lazyLocaleBackend = {
  type: "backend",
  init() {},
  read(language, namespace, callback) {
    const load = lazyLocales[`./locales/${language}/translation.json`];
    if (!load) return callback(null, {});
    load().then((translation) => callback(null, translation), (error) => callback(error, null));
  },
};
// Each locale JSON is the contents of the default namespace, so i18next
// resources must be nested under `translation`.
const resources = { en: { translation: en } };
// Prerendering at build time (src/entry-server.jsx) has no visitor: it always
// renders English, the language of the static HTML.
const inBrowser = typeof window !== "undefined";
let saved = null;
try { saved = inBrowser ? localStorage.getItem("rafiki-language") : null; } catch { /* storage can be disabled by the browser */ }
const queryLanguage = inBrowser ? new URLSearchParams(window.location.search).get("lang") : null;
const browserLanguage = inBrowser ? navigator.language?.slice(0, 2).toLowerCase() : null;
const initialLanguage = supportedLanguages.includes(saved)
  ? saved
  : supportedLanguages.includes(queryLanguage)
    ? queryLanguage
    : supportedLanguages.includes(browserLanguage)
      ? browserLanguage
      : "en";

/** Resolves once the visitor's language is loaded (immediately for English). */
export const i18nReady = i18n.use(lazyLocaleBackend).use(initReactI18next).init({
  resources,
  partialBundledLanguages: true,
  lng: initialLanguage,
  fallbackLng: "en",
  supportedLngs: supportedLanguages,
  defaultNS: "translation",
  interpolation: { escapeValue: false },
  returnNull: false,
  returnEmptyString: false,
  saveMissing: import.meta.env.DEV,
  missingKeyHandler: (languages, namespace, key) => {
    if (import.meta.env.DEV) {
      console.warn(`[i18n] Missing translation "${namespace}:${key}" for ${languages.join(", ")}`);
    }
  },
  // English is the authoritative final fallback. If a key is missing in both
  // the active language and English, never expose an implementation key.
  parseMissingKeyHandler: (key, defaultValue) => defaultValue ?? (import.meta.env.DEV ? "[missing translation]" : "Text unavailable"),
});

if (inBrowser) {
  i18n.on("languageChanged", (language) => {
    try { localStorage.setItem("rafiki-language", language); } catch { /* language remains active for this visit */ }
    document.documentElement.lang = language;
  });
  document.documentElement.lang = initialLanguage;
}

export default i18n;
