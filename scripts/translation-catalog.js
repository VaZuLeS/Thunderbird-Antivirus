const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { catalogFile } = require('./locale-catalogs.js');

const root = path.resolve(__dirname, '..');
const sourceLocale = 'en';
const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));

function readCatalog(locale) {
  return JSON.parse(fs.readFileSync(path.join(root, catalogFile(locale)), 'utf8'));
}

function messageTokens(message) {
  return (message.match(/\$\$|\$[A-Z_][A-Z0-9_]*\$|\$\d+/gi) || [])
    .map(token => token.toUpperCase()).sort();
}

function validateMessage(source, translation) {
  if (typeof translation !== 'string' || !translation.trim()) return 'translation must be a nonempty string';
  if (!isDeepStrictEqual(messageTokens(source), messageTokens(translation))) return 'substitutions differ from the source';
  return null;
}

function sourceFields(item) {
  return { source: item.message, context: item.description ?? '', placeholders: item.placeholders ?? {} };
}

module.exports = { root, sourceLocale, isRecord, readCatalog, messageTokens, validateMessage, sourceFields };
