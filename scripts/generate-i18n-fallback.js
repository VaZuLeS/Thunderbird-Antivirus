// English is bundled so missing/unsupported locale lookup never needs a network request.
const fs = require('node:fs');
const path = require('node:path');
const { locales } = require('./locale-catalogs.js');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'i18n.js');
const source = fs.readFileSync(file, 'utf8');
const catalog = JSON.parse(fs.readFileSync(path.join(root, '_locales/en/messages.json'), 'utf8'));
const start = source.indexOf('    const languages = ');
const end = source.indexOf('\n    // End generated catalog data.', start);
if (start < 0 || end < 0) throw new Error('Cannot locate the English fallback');
// Keep one line per key for readable diffs without shipping nested indentation.
const entries = Object.entries(catalog).map(([key,value]) => JSON.stringify(key) + ':' + JSON.stringify(value));
const updated = source.slice(0, start) + '    const languages = Object.freeze(' + JSON.stringify(locales) + ');\n' +
    '    const fallback = ' + '{\n' + entries.join(',\n') + '\n    }' + ';' + source.slice(end);
if (process.argv.includes('--check')) {
    if (source !== updated) { console.error('English fallback is stale; run node scripts/generate-i18n-fallback.js'); process.exitCode = 1; }
} else fs.writeFileSync(file, updated);
