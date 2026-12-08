const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const { isDeepStrictEqual, parseArgs } = require('node:util');
const { locales, plannedLocales, catalogFile } = require('./locale-catalogs.js');
const { root, sourceLocale, readCatalog, isRecord, sourceFields, validateMessage } = require('./translation-catalog.js');

const version = 1;

function targetCatalog(locale) {
  if (locale === sourceLocale || typeof locale !== 'string' ||
      !(Object.hasOwn(locales, locale) || Object.hasOwn(plannedLocales, locale))) {
    throw new Error(`Unknown translation target: ${locale}`);
  }
  return Object.hasOwn(locales, locale) ? readCatalog(locale) : {};
}

function exportTranslations(locale, source, target, previous) {
  const entries = [];
  for (const [key, item] of Object.entries(source)) {
    const fields = sourceFields(item);
    const older = previous?.[key];
    const changed = previous && (!older || !isDeepStrictEqual(fields, sourceFields(older)));
    if (!Object.hasOwn(target, key) || changed) {
      entries.push({ key, ...fields, translation: null });
    }
  }
  return { version, sourceLocale, locale, entries };
}

function importTranslations(exchange, source) {
  if (!isRecord(exchange) || exchange.version !== version || exchange.sourceLocale !== sourceLocale || !Array.isArray(exchange.entries)) {
    throw new Error('Expected a version 1 English translation exchange with an entries array');
  }
  const target = targetCatalog(exchange.locale);
  const seen = new Set();
  const updates = new Map();
  const problems = [];
  for (const [index, entry] of exchange.entries.entries()) {
    if (!isRecord(entry) || typeof entry.key !== 'string' || !Object.hasOwn(source, entry.key)) {
      problems.push(`entry ${index + 1}: unknown key ${JSON.stringify(entry?.key)}`);
      continue;
    }
    const { key, source: text, context, placeholders, translation } = entry;
    if (seen.has(key)) {
      problems.push(`${key}: duplicate entry`);
      continue;
    }
    seen.add(key);
    const item = source[key];
    if (!isDeepStrictEqual({ source: text, context, placeholders }, sourceFields(item))) {
      problems.push(`${key}: source message, context or placeholders changed; export it again`);
      continue;
    }
    if (translation === null) continue;
    const error = validateMessage(item.message, translation);
    if (error) {
      problems.push(`${key}: ${error}`);
      continue;
    }
    const updated = { ...target[key], message: translation };
    if (item.placeholders) updated.placeholders = item.placeholders;
    else delete updated.placeholders;
    updates.set(key, updated);
  }
  if (problems.length) throw new Error(problems.join('\n'));

  const merged = { ...target, ...Object.fromEntries(updates) };
  // Follow source order. Existing entries outside the exchange keep their values.
  return Object.fromEntries([...new Set([...Object.keys(source), ...Object.keys(merged)])]
    .filter(key => Object.hasOwn(merged, key)).map(key => [key, merged[key]]));
}

function readPrevious(ref) {
  const commit = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`],
    { cwd: root, encoding: 'utf8' }).trim();
  return JSON.parse(execFileSync('git', ['show', `${commit}:${catalogFile(sourceLocale)}`],
    { cwd: root, encoding: 'utf8' }));
}

function main([command, ...args]) {
  const options = { out: { type: 'string' } };
  if (command === 'export') Object.assign(options, { locale: { type: 'string' }, since: { type: 'string' } });
  else if (command === 'import') options.in = { type: 'string' };
  else throw new Error('Use i18n:export or i18n:import');
  const { values } = parseArgs({ args, options });
  if (!values.out) throw new Error('--out is required');
  const source = readCatalog(sourceLocale);
  let result;
  if (command === 'export') {
    const target = targetCatalog(values.locale);
    const previous = values.since === undefined ? undefined : readPrevious(values.since);
    result = exportTranslations(values.locale, source, target, previous);
  } else {
    if (!values.in) throw new Error('--in is required');
    result = importTranslations(JSON.parse(fs.readFileSync(values.in, 'utf8')), source);
  }
  fs.writeFileSync(values.out, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  console.log(values.out);
}

if (require.main === module) {
  try { main(process.argv.slice(2)); }
  catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { exportTranslations };
