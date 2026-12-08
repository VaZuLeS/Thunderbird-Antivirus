const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { JSDOM } = require('jsdom');
const ts = require('typescript');
const { locales, plannedLocales, pendingTranslations, catalogFiles } = require('./locale-catalogs.js');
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

  const pending = new Set(pendingTranslations[locale]);
  for (const key of manifestKeys) {
    if (!Object.hasOwn(catalog, key)) report.fail(`${locale}/${key}: required by the manifest`);
  }
  for (const key of Object.keys(source)) {
    if (Object.hasOwn(catalog, key) || manifestKeys.has(key)) continue;
    if (pending.has(key)) report.note(`${locale}/${key}: awaiting translation`);
    else report.fail(`${locale}/${key}: missing translation`);
  }
}

function literalKeys(expression) {
  if (!expression) return [];
  if (ts.isStringLiteralLike(expression)) return [expression.text];
  if (ts.isConditionalExpression(expression)) return [...literalKeys(expression.whenTrue), ...literalKeys(expression.whenFalse)];
  return [];
}

function* scriptKeys(file) {
  const tree = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const names = new Set(file === 'onboarding.js' ? ['text'] : ['msg', 'uiText', 't']);
  function* visit(node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const wrapper = ts.isIdentifier(callee) && names.has(callee.text);
      const catalogMethod = ts.isPropertyAccessExpression(callee) &&
          ((callee.name.text === 'get' && callee.expression.getText(tree) === 'ThundyI18n') ||
           (callee.name.text === 'getMessage' && callee.expression.getText(tree) === 'browser.i18n'));
      if (wrapper || catalogMethod) yield* literalKeys(node.arguments[0]);
    }
    for (const child of node.getChildren(tree)) yield* visit(child);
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
  for (const [locale, keys] of Object.entries(pendingTranslations)) {
    if (locale === sourceLocale || !Object.hasOwn(locales, locale)) report.fail(`Invalid pending translation locale: ${locale}`);
    for (const key of keys) {
      if (!Object.hasOwn(source, key) || manifestKeys.has(key)) report.fail(`Invalid pending translation: ${locale}/${key}`);
    }
  }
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
