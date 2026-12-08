// Endonyms keep the language selector readable regardless of the current UI language.
const locales = Object.freeze({
  bg: 'Български', cs: 'Čeština', da: 'Dansk', de: 'Deutsch', el: 'Ελληνικά',
  en: 'English', es: 'Español', et: 'Eesti', fi: 'Suomi', fr: 'Français',
  ga: 'Gaeilge', hr: 'Hrvatski', hu: 'Magyar', it: 'Italiano', lt: 'Lietuvių',
  lv: 'Latviešu', mt: 'Malti', nl: 'Nederlands', pl: 'Polski', pt: 'Português',
  ro: 'Română', sk: 'Slovenčina', sl: 'Slovenščina', sv: 'Svenska',
});

// Move a locale into `locales` only when its reviewed catalog is ready to ship.
const plannedLocales = Object.freeze({
  az: 'Azərbaycanca', be: 'Беларуская', bs: 'Bosanski', ca: 'Català',
  cnr: 'Crnogorski', hy: 'Հայերեն', is: 'Íslenska', ka: 'ქართული',
  kk: 'Қазақша', la: 'Latina', lb: 'Lëtzebuergesch', mk: 'Македонски',
  nb: 'Norsk bokmål', nn: 'Norsk nynorsk', rm: 'Rumantsch', ru: 'Русский',
  sq: 'Shqip', 'sr-Cyrl': 'Српски (ћирилица)', 'sr-Latn': 'Srpski (latinica)',
  tr: 'Türkçe', uk: 'Українська',
});

const catalogFile = code => `_locales/${code.replaceAll('-', '_')}/messages.json`;
const catalogFiles = Object.keys(locales).map(catalogFile);
// For existing catalogs, list exact keys awaiting translation after a source addition.
const pendingTranslations = Object.freeze({});

module.exports = { locales, plannedLocales, pendingTranslations, catalogFile, catalogFiles };
