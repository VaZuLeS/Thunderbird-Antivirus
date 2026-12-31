const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { JSDOM } = require('jsdom');
const { parse } = require('acorn');
const { locales, plannedLocales, catalogFiles } = require('./locale-catalogs.js');
const { ALLOWED_FILES } = require('./verify-package.js');
const { root, sourceLocale, isRecord, readCatalog, messageTokens, validateMessage } = require('./translation-catalog.js');

const read = file => fs.readFileSync(path.join(root, file), 'utf8');

function checkLocaleList(report) {
  const seen = new Set();
  for (const [locale, label] of [...Object.entries(locales), ...Object.entries(plannedLocales)]) {
    const lower = locale.toLowerCase();
    if (seen.has(lower) || !/^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/.test(locale) || !label.trim()) {
      report.fail(`Invalid or duplicate locale: ${locale}`);
    }
    seen.add(lower);
  }
  if (!Object.hasOwn(locales, sourceLocale)) report.fail(`The source language ${sourceLocale} must ship`);
  const expected = new Set(catalogFiles);
  for (const directory of fs.readdirSync(path.join(root, '_locales'))) {
    const file = `_locales/${directory}/messages.json`;
    if (!expected.has(file)) report.fail(`Unreleased catalog: ${file}`);
  }
}

function checkCatalog(locale, catalog, source, manifestKeys, report) {
  if (!isRecord(catalog)) {
    report.fail(`${locale}: expected an object of messages`);
    return;
  }
  const seen = new Set();
  for (const [key, item] of Object.entries(catalog)) {
    const id = `${locale}/${key}`;
    const lower = key.toLowerCase();
    if (!/^[A-Za-z0-9_]+$/.test(key) || seen.has(lower)) report.fail(`${id}: invalid or duplicate message key`);
    seen.add(lower);
    if (!isRecord(item) || typeof item.message !== 'string' || !item.message.trim()) {
      report.fail(`${id}: expected a nonempty message`);
      continue;
    }
    if (!Object.hasOwn(source, key)) {
      report.fail(`${id}: missing from source catalog`);
      continue;
    }
    if (locale === sourceLocale) {
      const placeholders = item.placeholders ?? {};
      const names = messageTokens(item.message).filter(token => /^\$[A-Z_]/.test(token));
      if (!isRecord(placeholders) || names.some(token => !Object.hasOwn(placeholders, token.slice(1, -1).toLowerCase())) ||
          Object.entries(placeholders).some(([name, value]) => !/^[a-z_][a-z0-9_]*$/.test(name) ||
            typeof value?.content !== 'string' || !value.content)) {
        report.fail(`${id}: invalid placeholder definitions`);
      }
    } else if (typeof source[key]?.message === 'string') {
      const error = validateMessage(source[key].message, item.message);
      if (error) report.fail(`${id}: ${error}`);
      if (!isDeepStrictEqual(source[key].placeholders ?? {}, item.placeholders ?? {})) {
        report.fail(`${id}: placeholder definitions differ from the source`);
      }
    }
  }

  for (const key of manifestKeys) {
    if (!Object.hasOwn(catalog, key)) report.fail(`${locale}/${key}: required by the manifest`);
  }
  for (const key of Object.keys(source)) {
    if (Object.hasOwn(catalog, key) || manifestKeys.has(key)) continue;
    report.fail(`${locale}/${key}: missing translation`);
  }
}

function literalKeys(expression) {
  if (!expression) return [];
  if (expression.type === 'Literal' && typeof expression.value === 'string') return [expression.value];
  if (expression.type === 'TemplateLiteral' && !expression.expressions.length) return [expression.quasis[0].value.cooked];
  if (expression.type === 'ConditionalExpression') return [...literalKeys(expression.consequent), ...literalKeys(expression.alternate)];
  return [];
}

function* scriptKeys(file) {
  const source = read(file);
  const tree = parse(source, { ecmaVersion: 'latest' });
  const names = new Set(file === 'onboarding.js' ? ['text'] : ['msg', 'uiText', 't']);
  // The queue's t() reads its inline German/English dictionary.
  const queueLabels = new Set();
  function* visit(node) {
    if (file === 'queue_ui.js' && node.type === 'VariableDeclarator' && node.id.name === 'words') {
      for (const prop of node.init.properties) {
        const labels = prop.value.value.split('|');
        if (labels.length !== 2 || labels.some(label => !label.trim())) throw Error('Incomplete queue label: ' + prop.key.name);
        queueLabels.add(prop.key.name);
      }
    }
    if (node.type === 'CallExpression') {
      const callee = node.callee;
      const wrapper = callee.type === 'Identifier' && names.has(callee.name);
      const catalogMethod = callee.type === 'MemberExpression' && !callee.computed &&
          ((callee.property.name === 'get' && source.slice(callee.object.start, callee.object.end) === 'ThundyI18n') ||
           (callee.property.name === 'getMessage' && source.slice(callee.object.start, callee.object.end) === 'browser.i18n'));
      if (wrapper || catalogMethod) {
        for (const key of literalKeys(node.arguments[0])) {
          if (file === 'queue_ui.js' && wrapper && callee.name === 't') {
            if (!queueLabels.has(key)) throw Error('Unknown queue label: ' + key);
          } else yield key;
        }
      }
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) if (child?.type) yield* visit(child);
      } else if (value?.type) yield* visit(value);
    }
  }
  yield* visit(tree);
}

function pageKeys(file) {
  const { window } = new JSDOM(read(file));
  try {
    const attributes = ['data-i18n', 'data-i18n-title', 'data-i18n-placeholder', 'data-i18n-aria-label'];
    return attributes.flatMap(attr => [...window.document.querySelectorAll(`[${attr}]`)].map(el => el.getAttribute(attr)));
  } finally { window.close(); }
}

function main() {
  const report = {
    fail(message) { console.error(message); process.exitCode = 1; },
    note(message) { console.log(message); },
  };
  checkLocaleList(report);
  const source = readCatalog(sourceLocale);
  if (!isRecord(source)) throw new Error('Expected an English source catalog');
  const manifest = read('manifest.json');
  if (JSON.parse(manifest).default_locale !== sourceLocale) report.fail(`Manifest default_locale must be ${sourceLocale}`);
  const manifestKeys = new Set([...manifest.matchAll(/__MSG_(\w+)__/g)].map(([, key]) => key));
  for (const locale of Object.keys(locales)) {
    try { checkCatalog(locale, readCatalog(locale), source, manifestKeys, report); }
    catch (error) { report.fail(`${locale}: ${error.message}`); }
  }
  for (const file of new Set(ALLOWED_FILES)) {
    const keys = file.endsWith('.html') ? pageKeys(file) : file.endsWith('.js') && !file.includes('/') ? scriptKeys(file) : [];
    for (const key of new Set(keys)) {
      if (!Object.hasOwn(source, key)) report.fail(`${file}: unknown translation reference ${JSON.stringify(key)}`);
    }
  }
  if (!process.exitCode) report.note(`${Object.keys(locales).length} shipped catalogs, ${Object.keys(plannedLocales).length} additional translation targets`);
}

try { main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
