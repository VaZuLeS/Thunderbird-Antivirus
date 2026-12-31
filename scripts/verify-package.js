/**
 * Verifies the content of the built XPI.
 *
 * The store package must contain runtime files and required license notices.
 * Tests, documentation, lock files and legacy Manifest V2 leftovers are excluded.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { catalogFiles } = require('./locale-catalogs.js');

const ALLOWED_FILES = [
  'manifest.json',
  'onboarding.html',
  'onboarding.js',
  'onboarding.css',
  ...catalogFiles,
  'i18n.js',
  'runtime.js',
  'enterprise_profiles.js',
  'enterprise_setup.html',
  'enterprise_setup.js',
  'link_audit.js',
  'audit.js',
  'audit.html',
  'risk.js',
  'sanitize.js',
  'scan_policy.js',
  'scan_jobs.js',
  'queue_store.js', 'queue_worker.js', 'queue_open.js', 'queue.html', 'queue_ui.js', 'queue.css',
  'providers.js',
  'message_ui.js',
  'vendor/tldts.js',
  'vendor/tldts.LICENSE',
  'background.js',
  'db.js',
  'api.js',
  'api_gateway.js',
  'api_diagnostics.js',
  'api_debug.html',
  'api_debug.js',
  'api_debug.css',
  'provider_results.js',
  'provider_registry.js',
  'security.js',
  'managed_policy.js',
  'incident_reporting.js',
  'security_links.js',
  'security_client.js',
  'security_page.js',
  'attachment_download.js',
  'attachment_download.html',
  'attachment_download_page.js',
  'link_review.html',
  'link_review.js',
  'security.html',
  'security.css',
  'analysis_status.js',
  'hybrid_report.js',
  'hybrid_report.html',
  'hybrid_report.css',
  'source_export.js',
  'source_export.html',
  'options.html',
  'options.js',
  'popup.html',
  'privacy.html',
  'theme.css',
  'theme.js',
  'design_system.js',
  'design.css',
  'options.css',
  'LICENSE'
];
// Runtime files and license notices that must be inside the package.
const REQUIRED_FILES = [
  'manifest.json',
  'onboarding.html',
  'onboarding.js',
  'onboarding.css',
  ...catalogFiles,
  'i18n.js',
  'runtime.js',
  'enterprise_profiles.js',
  'enterprise_setup.html',
  'enterprise_setup.js',
  'link_audit.js',
  'audit.js',
  'audit.html',
  'risk.js',
  'sanitize.js',
  'scan_policy.js',
  'scan_jobs.js',
  'queue_store.js', 'queue_worker.js', 'queue_open.js', 'queue.html', 'queue_ui.js', 'queue.css',
  'providers.js',
  'message_ui.js',
  'vendor/tldts.js',
  'vendor/tldts.LICENSE',
  'background.js',
  'db.js',
  'api.js',
  'api_gateway.js',
  'api_diagnostics.js',
  'api_debug.html',
  'api_debug.js',
  'api_debug.css',
  'provider_results.js',
  'provider_registry.js',
  'security.js',
  'managed_policy.js',
  'incident_reporting.js',
  'security_links.js',
  'security_client.js',
  'security_page.js',
  'attachment_download.js',
  'attachment_download.html',
  'attachment_download_page.js',
  'link_review.html',
  'link_review.js',
  'security.html',
  'security.css',
  'analysis_status.js',
  'hybrid_report.js',
  'hybrid_report.html',
  'hybrid_report.css',
  'source_export.js',
  'source_export.html',
  'options.html',
  'options.js',
  'popup.html',
  'privacy.html',
  'theme.css',
  'theme.js',
  'design_system.js',
  'design.css',
  'options.css',
  'LICENSE'
];
const ALLOWED_PREFIXES = ['img/'];
const FORBIDDEN = [
  /^benchmark_/,
  /install\.rdf$/,
  /\.test\.js$/,
  /_test\.js$/,
  /\.dev\.js$/,
  /^docs\//,
  /^enterprise\//,
  /^test\//,
  /^testdata\//,
  /^tools\//,
  /^scripts\//,
  /^examples\//,
  /\.md$/,
  /^package(-lock)?\.json$/,
  /\.sh$/,
  /^\.webextignore$/
];
// Six complete catalogs and a bundled Public Suffix List require more than the former 400 KiB budget.
// First-install wizard adds six-language instructions, UI and bundled fallback.
// 1.24.6 ships 47 allowlisted files including analysis_status, source_export and remote provider parsers.
// Generator sources stay excluded; retain a small, explicit size budget.
// Include the complete protection, consent and scan workflow in all 24 catalogs.
// Per-service URL consent and link findings in all catalogs (+64 KiB).
// Persistent check queue, scheduler, settings and viewer (+64 KiB).
const MAX_UNCOMPRESSED_BYTES = (4288 + Math.max(0, catalogFiles.length - 24) * 256) * 1024;

/**
 * Picks the artifact to check. `web-ext` writes one ZIP per version into the
 * artifacts directory, so "the last entry after sorting the names" would happily
 * validate an old build (a lexicographic sort puts `...-1.6.zip` after
 * `...-1.10.zip`). We therefore prefer the newest modification time and fall
 * back to the highest version number embedded in the file name.
 */
function selectArtifact(artifactsDir) {
  const names = fs.readdirSync(artifactsDir).filter((name) =>
    (name.endsWith('.zip') || name.endsWith('.xpi')) && !/^thundy-python-receiver-\d+\.\d+\.\d+\.zip$/.test(name));
  if (names.length === 0) return null;
  const versionOf = (name) => {
    const match = name.match(/-(\d+(?:\.\d+)*)(?:\.zip|\.xpi)$/);
    return match ? match[1].split('.').map((part) => parseInt(part, 10) || 0) : [];
  };
  const compareVersions = (a, b) => {
    const av = versionOf(a);
    const bv = versionOf(b);
    const length = Math.max(av.length, bv.length, 1);
    for (let i = 0; i < length; i += 1) {
      const diff = (av[i] || 0) - (bv[i] || 0);
      if (diff !== 0) return diff;
    }
    return 0;
  };
  const sorted = names.slice().sort((a, b) => {
    const versionDiff = compareVersions(a, b);
    if (versionDiff !== 0) return versionDiff;
    return fs.statSync(path.join(artifactsDir, a)).mtimeMs -
      fs.statSync(path.join(artifactsDir, b)).mtimeMs;
  });
  return path.join(artifactsDir, sorted[sorted.length - 1]);
}


function listPackage(artifactPath) {
  const output = execFileSync(process.platform==='win32'?'python':'python3', ['-c', `
import json, sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
print(json.dumps([{"name": i.filename, "size": i.file_size} for i in z.infolist()]))
`, artifactPath], { encoding: 'utf8' });
  return JSON.parse(output);
}

function main() {
  const artifactsDir = process.argv[2] || './build';
  if (!fs.existsSync(artifactsDir)) {
    console.error('Artifacts directory does not exist: ' + artifactsDir);
    process.exitCode = 1;
    return;
  }

  const artifact = selectArtifact(artifactsDir);
  if (!artifact) {
    console.error('No XPI/ZIP artifact found in ' + artifactsDir);
    process.exitCode = 1;
    return;
  }

  const entries = listPackage(artifact);
  const files = entries.filter((entry) => !entry.name.endsWith('/'));
  const names = files.map((file) => file.name);
  const problems = [];

  for (const file of files) {
    if (ALLOWED_FILES.includes(file.name)) continue;
    if (ALLOWED_PREFIXES.some((prefix) => file.name.startsWith(prefix))) continue;
    problems.push('unexpected file in package: ' + file.name);
  }
  for (const file of files) {
    if (FORBIDDEN.some((pattern) => pattern.test(file.name))) {
      problems.push('forbidden file in package: ' + file.name);
    }
  }
  for (const required of REQUIRED_FILES) {
    if (!names.includes(required)) {
      problems.push('required file is missing from the package: ' + required);
    }
  }

  const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  if (totalBytes > MAX_UNCOMPRESSED_BYTES) {
    problems.push('package is larger than expected: ' + totalBytes + ' bytes (limit ' + MAX_UNCOMPRESSED_BYTES + ')');
  }

  console.log('package: ' + artifact);
  console.log('files: ' + files.length + ', uncompressed size: ' + totalBytes + ' bytes');
  for (const file of files) console.log('  ' + file.name);

  if (problems.length > 0) {
    for (const problem of problems) console.error('PACKAGE CHECK FAILED: ' + problem);
    process.exitCode = 1;
    return;
  }

  console.log('Package content is valid.');
}

if (require.main === module) {
  main();
}

module.exports = { ALLOWED_FILES, ALLOWED_PREFIXES, REQUIRED_FILES, FORBIDDEN, MAX_UNCOMPRESSED_BYTES, selectArtifact };
