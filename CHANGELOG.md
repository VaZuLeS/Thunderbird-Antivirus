# Changelog

## 1.27.2 — 2026-12-30

- Pause all API requests to a provider when its quota is exhausted. Keep the deadline across Thunderbird restarts and cache clears while other providers continue checking.
- Track blocked and failed checks in a local IndexedDB queue. Open it from the toolbar, the scanner popup or settings. Filter by date, provider, operation, status, reason, technical severity and threat level.
- Configure retries by provider and operation. Report, hash and search requests retry automatically by default. URL submissions and file uploads require confirmation by default.
- Keep completed checks and their attempt history for 30 days by default. Adjust retention without removing pending checks or active quota restrictions.
- [Release notes in German and English](docs/releases/1.27.2.md)

## 1.27.1 — 2026-12-30

- Keep rescan controls and feedback attached to the correct unchanged MIME part when provider results refresh. Ignore stale replies from older report reads.
- Cover overlapping reads and identical attachments in regression tests. Update development dependencies used for extension validation.
- [Release notes in German and English](docs/releases/1.27.1.md)

## 1.27.0 — 2026-12-29

- Show per-link verdicts, scanner warnings, incomplete results and risk contributions from Hybrid Analysis and urlscan.io.
- Add separate, default-off permissions for automatic full URL submission at the Maximum privacy tier. Exclude detected sensitive links.
- Use detection counts for isolated findings, preserve the strongest verdict per link and refresh existing reports without resubmitting.
- [Release notes in German and English](docs/releases/1.27.0.md)

## 1.26.4 — 2026-12-08

- [Link review, local score details, audit filters and incident analysis](docs/releases/1.26.4.md)

## 1.26.3 — 2026-11-24

- Add configurable severity colors, pending URL scan summaries, detailed provider evidence, optional direct opening and adjustable link audit retention.
- Require individual approval before sending a full URL or attachment. Preserve existing consent when saving ordinary settings, and continue scanning when the source archive is full.
- Allow independent provider activation, explain API key setup, and support all 24 official EU languages.
- Include named threat detections in opt-in incident reports. Improve the Python receiver's SMTP retry, status and manual recovery.

## 1.26.2 — 2026-11-23

- Managed Thunderbird policies for separate link and attachment thresholds, protected opening and saving, and optional HTTPS incident reporting.
- Clearer findings in the message and popup, live appearance updates, and policy blocks in the link log.
- Standalone Python incident receiver with HTTPS, a durable SQLite outbox, and HTML and plain-text SMTP notification emails.

## 1.24.8 — 2026-11-06

- Implement durable message content key derivation and storage key resolution (`deriveMessageContentKey`, `resolveMessageStorageKey`) in `db.js` and `background.js` (AVN-009).
- Add local protection profiles (`LocalProtectionProfile`) with live difference preview and JSON schema validation (`docs/schemas/local-protection-profile-v1.json`) in `options.js` (AVN-010).
- Expand synthetic risk corpus with PSL-aware subdomains, official brand whitelist counterexamples, typosquatting and verified malicious attachment/link findings in `testdata/risk-behavior.json` (AVN-005).
- Enforce strict documentation and version parity checks in `tools/docs-links.dev.cjs` and `scripts/pre-submit-checks.js` (AVN-016).
- Upgrade CI workflows and action steps to Node.js 24 LTS.

## 1.24.7 — 2026-11-06

- Vollständiger Hybrid Analysis v2 API-Parser (`normalizeHybridAnalysisReport`) für Overview-, Summary-, Hash-Search- und Quick-Scan-Payloads mit automatischem Fallback auf `/api/v2/quick-scan/{id}` bei 404 und sofortiger Persistierung fertiger Quick-Scan-Antworten.
- Korrigierte Normalisierung externer Threat-Intel-Provider (AbuseIPDB `isWhitelisted`-Vorrang, URLScan.io `brands` und Screenshot-/Report-Links, URLhaus-Host-Berichte).
- Offline-Darstellung gespeicherter fertiger Anhang- und Link-Berichte ohne aktive Einwilligung oder API-Key.
- Direkte Integration verifizierter Anhang- und Link-Befunde in `calculateThreatScore` und sofortiges `refreshThreatBanner`.

## 1.24.4 — unreleased development (2026-11-02)

- Separate unbound source history from current observations in all six languages; show all recorded service names without inheriting old numeric-ID verdicts. Save new cumulative context snapshots under independent UUIDs, preserving legacy source fields and exposing capacity/commit failures. Require an actual attachment hash match before showing a named cached report (docs/QUELLENHISTORIE_ZUORDNUNG.md).
- Recover the demonstrated multipart UTF-8/quoted-printable text loss through bounded verification of Thunderbird-provided raw text parts. Use one analysis input path for message/source checks, manual links and new link decisions; preserve genuine replacement characters and historical decisions. Invalid or unverifiable input remains incomplete (docs/UNICODE_NACHRICHTENEINGANG.md).
- Mark unavailable/decryption-failed message content as incomplete and read failures as unavailable in both source views and the popup risk card, in all six languages. Keep empty messages and attachment coverage distinct; retain original data and allow a later successful retry.
- Verify Unicode filenames, actual binary attachment bytes and unavailable-content UI under Linux Thunderbird 140/153. Record a remaining decoded quoted-printable/Unicode discrepancy; no general MIME/Crypto or durable identity claim (docs/PRUEFUMFANG_NACHRICHTENINHALT.md).
- Follow-up on 2026-11-03: read resource labels from the actual message, filter popup records and keep original link references; bind manual URL requests explicitly instead of guessing by a shared header.
- Enforce observable cache expiry and idle disposal, limit active source contexts to 200, and reject late observer responses after eviction without deleting stored decisions.
- Native identity probe demonstrates numeric message-ID reassignment after restart. Durable binding/migration remains open; see docs/FORTSCHRITT_AVN_001_002_009.md before a release claim.
- Extend real Linux identity checks to equal-metadata/different-content messages, copy/move, flags, compaction and profile restore. Mutable local headers also invalidate unfiltered raw-message hashes as durable keys; document the next storage contract without migrating data (docs/IDENTITAET_ANALYSEBEFUNDE.md).

- Show pending external checks immediately and bind findings to MIME parts, links or the message transport context; retain unknown historical summaries.
- Keep resource details compact, preserve keyboard focus during refresh, filter differing resource inventories even with duplicate headers, and prevent late cache writes after deletion. Full durable isolation remains open.
- Clarify that disabling new external requests does not remove stored external reports. Follow-up validation: docs/UMSETZUNG_INFORMATIONSDARSTELLUNG_ANALYSEQUELLEN.md.

- Show message-bound analysis sources in the message view and toolbar popup for all five external providers, including successful checks without detections.
- Distinguish live responses, cache and historical reports, submissions, incomplete checks and failures; preserve original observation times and available warnings.
- Ship the same theme-aware, keyboard-accessible source display in all six languages. No additional external requests or consent changes.
- Validation and limits: docs/ANALYSEQUELLEN_1_24_4.md. Not published or ATN-signed.

## 1.24.3 — unreleased candidate (2026-11-02)

- Restore released analysis-report persistence/polling and provider-auth wiring; bind late reports to the active popup/submission.
- Explain pending audit decisions and localize cancellation reasons without rewriting history.
- Fix reproducible dependencies/PSL, distinguish the web simulation, bind release evidence to tested bytes and add explicit offline audit review.
- Validation and native limits: docs/live_test_1_24_3.md. No publication, ATN approval or productive enterprise activation claimed.


## 1.24.2 — 2026-10-17

- Wire the gateway's provider auth-injection layer (PA-8): `setApikey` is now called on startup and on every key change for Hybrid Analysis, VirusTotal, urlscan.io, URLhaus and AbuseIPDB. The injection is defense in depth only — adapter-provided auth headers are never overridden.
- urlscan.io result fetches now carry the `API-Key` header, making the polling of `unlisted` scan results robust against future urlscan policy changes (previously only public-by-UUID access).
- No changes to endpoints, consent model, privacy tiers or scan behavior.

## 1.24.1 — 2026-10-17

- Provider connection audit across all five analysis services (Hybrid Analysis, VirusTotal, urlscan.io, URLhaus, AbuseIPDB): endpoints, methods and authentication headers verified against the provider APIs — no functional defects found.
- Remove the `user-agent: Falcon` request header (a forbidden header name for `fetch`; it was never actually sent) and a redundant `scan_type` header (the multipart/form body already carries it).
- Declare `https://www.virustotal.com/*` explicitly in `optional_host_permissions` (previously covered only via the `*.virustotal.com` wildcard), making the VirusTotal permission grant deterministic.
- Corrected a test-only key mismatch in the live runner banner check (`bannerScanSender`).

## 1.24.0 — 2026-10-16

- Deliver the finished Hybrid Analysis protocol to the popup: poll `IN_PROGRESS` overview results automatically (3 attempts, 5 s apart), show job/submission ID, SHA-256 and retrieval time in every result card, store the finished protocol locally for offline display after reopening the popup, and invalidate stored protocols on new submissions (rescan, manual upload, URL scan, auto upload). Six new UI strings in EN/DE/FR/ES/IT/PL.
- Extend the browser/axe CI with analysis-protocol cases (`hybrid-stored`, `hybrid-poll`): offline protocol card without consent or network requests and the `IN_PROGRESS` → finished transition with exactly two overview requests.
- Document the analysis-protocol lifecycle in the reviewer notes (§4.1) and the local protocol storage in the privacy policy (§8).
- Fix the store-readiness gate C5 screenshot scan to include sub-directories, so the real Thunderbird acceptance screenshots are recognized.

## 1.23.0 — 2026-10-15

- Keep link-dialog focus inside the modal during asynchronous browser handoff and restore the retry action on opening failure.

- Keep historical audit verdicts/providers separate from later checks, localize verdict labels in all six languages, and preserve raw export evidence. Cover populated audit/popup views and injected message-link flows in browser CI.

- Add reproducible six-language browser/axe CI; fix main landmarks, inline-link identification, scroll-region keyboard focus and audit-dialog naming.

- Share one design contract and generated component CSS across the add-on and all seven offline admin renderers; preserve CSP, signatures, filters and complete exports.
- Add document-local, script-free theme/accent/density controls to offline reports; add independently saved comfortable/compact density to the add-on.
- Reduce the event review to five primary columns with chronological sorting, localized times and expandable original details.
- Show admin profile changes against the saved selection, discard, loading retry and recoverable save failures; block writes/exports after failed loading.
- Keep verification warnings visible while collapsing technical proof and JSON details; retain fixed scanner popup sizing.

- Redesign settings with section navigation, clearer form groups, modern spacing and a persistent save action.
- Add a shared local theme system: follow Thunderbird, light or dark, and four accent palettes, fully translated in EN/DE/FR/ES/IT/PL.
- Save appearance independently, update open add-on pages, and apply themes to the wizard, scanner, local tools and isolated message security UI.
- Read native Thunderbird popup colors with the theme permission, validate contrast and fall back safely; preserve semantic warning colors and existing scan consent.


## 1.22.0 — 2026-10-14

- Open a dedicated setup wizard on first installation; updates never reopen it automatically.
- Guide users through welcome, link protection/local audit and optional provider configuration in EN/DE/FR/ES/IT/PL.
- Save only the chosen link-protection setting and completion marker; leave API keys, external consent, sender approvals and logs intact.
- Reopen the wizard from settings, postpone without writing, and show retryable save/opening failures.
- Distribute the current source under GPL version 3 only and require the full license text in the XPI.


## 1.21.0 — 2026-10-14

- Add optional hosting, SSO, device-management, SIEM and ticket configuration profiles with editable vendor combinations.
- Provide a six-language offline settings assistant, local selection storage, JSON draft export and a matching Node CLI.
- Keep every integration disabled and omit secret values and user activity; profile selection does not change existing scan consent.
- Reject unknown profile inputs, refuse CLI file overwrites and test all 3,125 combinations plus save/export/reset in six languages.
- Document activation prerequisites and remaining enterprise implementation work; profile selection does not deploy or connect services.

## 1.20.0 — 2026-10-13

- Persist intercepted link decisions with full URL, timestamp, local message/link score, provider verdict and decision-time snapshots. Distinguish successful browser handoff, cancellation, opening failure and pending interactions.
- Add a six-language review page with URL/date/outcome/score filters, pagination, high-risk opened highlighting and complete filtered JSON/CSV exports.
- Serialize local audit writes, apply 30-day/2,000-entry/2-MiB retention and separate audit deletion from cache clearing.
- Add export checksum verification and spreadsheet formula protection; document local audit limits, privacy and enterprise feature priorities.
- Verify 517 automated tests, 0 lint errors and 48 browser layout cases. Real Thunderbird acceptance remains pending.


## 1.19.1 — 2026-10-13

- Fix the message-action popup collapsing to a narrow strip by removing viewport-dependent auto-sizing.
- Open confirmed links through Thunderbird’s `windows.openDefaultBrowser` API, validate the current message and HTTP(S) scheme, and keep failures visible with retry.
- Redesign the link dialog with Thundy AV branding, destination domain, expandable full URL, clear warning/unknown states, dark mode and email-style isolation.
- Preserve native right-click context menus; handle normal, modified and middle clicks, Escape, cancellation and changing link/message contexts.
- Improve the popup hierarchy with a local risk meter, explanatory limits, collapsible technical metadata and persistent consent information. Empty cached results no longer imply that the message contains no attachments or links.
- Translate all new labels into EN/DE/FR/ES/IT/PL and add opening/cancellation regression coverage.


## 1.19.0 — 2026-10-13

- Bundle English, German, French, Spanish, Italian and Polish for options, popup, warnings, errors and local privacy information.
- Require message/sender authorization for automatic external scans, enforce the URL privacy tier, and store consent only after the combined permission request succeeds.
- Intercept link navigation with an accessible result dialog, including middle-click and keyboard handling.
- Enable local checks without Hybrid Analysis credentials and process text/HTML attachments and MIME part arrays.
- Add expiring reputation caches, bounded provider/attachment concurrency, safe GET retries, transaction-aware persistence and result retention.
- Bundle a pinned Public Suffix List, require configured trusted authentication servers, separate risk/sanitizer modules and expand CI to every test and package check.
- Pending: real Thunderbird 140 ESR/current-client verification and screenshots before release.

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The project uses semantic versioning
for the add-on version in `manifest.json`. Releases are cut from tags in the GitHub repository
(https://github.com/VaZuLeS/Thunderbird-Antivirus).

## [Unreleased]

- Nothing yet.

## [1.6.2] – 2026-10-01

Store-readiness release: behebt die Blocker der Problemanalyse (siehe
[docs/PROBLEMANALYSE_STORE_READINESS.md](docs/PROBLEMANALYSE_STORE_READINESS.md) und
[docs/decisions.md](docs/decisions.md)). Keine übertragene Version dieses Add-ons existiert bisher bei
addons.thunderbird.net (`api/v4/.../thundy-av@bludau-it-services.de` → 404), deshalb ist 1.6.2 die erste
veröffentlichte Version dieses Zweigs.

### Fixed

- **Datenübermittlung ohne Zustimmung im Popup:** `api.js` fragte Hybrid Analysis direkt ab, obwohl die
  globale Zustimmung ausgeschaltet war. Das Popup prüft jetzt vor jedem Netzwerkzugriff die Zustimmung und
  zeigt sonst ausschließlich das **lokal** gespeicherte Ergebnis.
- **Popup-Berichtsanzeige:** zwei undefinierte Bezeichner (`syncFragment`, `container`) warfen einen
  `ReferenceError`, sodass der Analysebereich nie gerendert wurde.
- **Kontextmenüs ohne Wirkung:** die Berechtigung `menus` fehlte im Manifest; beide Einträge
  („Link scannen“, „Alle Links dieser Nachricht scannen“) wurden stillschweigend nie erzeugt.
- **Datenschutz-Stufe umgangen:** der manuelle Anhang-Upload und der manuelle URL-Scan übergingen die
  Stufe. Jetzt gilt: Anhang-Upload ab `balanced`, URL-Upload nur `max`; in `strict` erscheint ein Hinweis
  mit Link in die Einstellungen.
- **Fehlende Host-Berechtigung** führte zu undurchsichtigen Netzwerkfehlern. Jeder Provider-Aufruf prüft
  jetzt vorab (`HOST_PERMISSION_MISSING` mit klarem Text und Weg in die Einstellungen); der automatische
  Anhang-Upload läuft zusätzlich über das zentrale Gateway mit Timeout.
- **IP-Reputations-Cache** speicherte „nicht auffällig“-Ergebnisse aus der Zeit **ohne** Zustimmung und
  verhinderte so spätere echte Abfragen.
- **Injektionsfehler** in der Nachrichtenansicht wurden nur ins Log geschrieben; sie werden jetzt einmal
  pro Sitzung als Benachrichtigung gemeldet.
- **Paket enthielt Entwicklerdateien** (`test_regex_escape*.js`), die Paketprüfung schlug fehl.
- **Manifest V3:** die MV2-Fallbacks (`onMessageDisplayed`, `getDisplayedMessage`) und der nicht
  existierende Zweig `scripting.messageDisplay.executeScript` sind entfernt.

### Changed

- **Daten-Deklaration:** `data_collection_permissions` jetzt
  `{ "required": ["none"], "optional": ["personalCommunications"] }`; die Zustimmung wird zusätzlich über
  `browser.permissions.request({ data_collection: ['personalCommunications'], permissions: ['sensitiveDataUpload'] })`
  in der Nutzergeste eingeholt und beim Abschalten zurückgegeben. Neue optionale Berechtigung
  `sensitiveDataUpload` (Thunderbird-Signal für das Hochladen sensibler Nutzerdaten), Berechtigung `menus`
  ergänzt.
- **Repository-Hygiene:** `pnpm-lock.yaml` entfernt (npm ist der alleinige Paketmanager),
  Entwickler-Skripte liegen unter `tools/*.dev.js`, `.webextignore` entfernt (wird von `web-ext` nicht
  gelesen), Testlauf arbeitet mit expliziter Dateiliste statt Discovery.
- **Gates:** Pre-Submit-Checks erzwingen Daten-Deklaration samt Laufzeit-Anfrage, `menus`-Berechtigung und
  verbieten MV3-entfernte APIs in Laufzeitdateien; der Lint-Filter verbirgt entfernte APIs nicht mehr.
  Neu: `npm run check` (voller Gate) und `npm run store-gate` (Go/No-Go mit Nachweis je Kriterium).
- **Dokumentation:** Datenschutzerklärung, Store-Listing, Reviewer-Notes, READMEs, Quickstart und
  Screenshot-Anleitung auf den geprüften Stand gebracht; Testdaten (`testdata/`) und Live-Test-Protokoll
  (`docs/live_test_protocol.md`) ergänzt.

## [1.6.0] – 2026-09-28

### Added

- **Global consent.** New option *"Externe Analyse erlauben"* (allow external analysis) with the default **off**. The
  background script enforces it for every transmission to a third-party service; without consent nothing is sent and
  the banner reports that no data was transmitted (`EXTERNAL_ANALYSIS_DISABLED`).
- **Banner with two actions.** The message-view banner now offers *"Nur diese Nachricht scannen"* and
  *"Absender dauerhaft scannen"*.
- **Privacy tiers**, now defaulting to `strict` (SHA-256 hashes and metadata only), `balanced` (additionally uploads
  unknown attachments) and `max` (additionally uploads URLs).
- **IP reputation** of sending mail servers (extracted from `Received` headers) via VirusTotal or AbuseIPDB –
  optional and configurable.
- **Localization** of manifest strings and banner texts via `_locales/` (English, German) including English
  fallbacks in `background.js`.
- Pre-submit checks for manifest, privacy policy and permissions (`scripts/pre-submit-checks.js`).
- Additional unit tests covering the consent, privacy-tier and permission flows.

### Changed

- Add-on renamed to **"Thundy AV – Email Scanner for Thunderbird"** (short name *Thundy AV*), new add-on ID
  `thundy-av@bludau-it-services.de`, new icons in 16/32/64 px, `options_ui.open_in_tab` enabled.
- Host permissions moved from `optional_permissions` to **`optional_host_permissions`**, patterns corrected, missing
  origins added (Hybrid Analysis, VirusTotal, urlscan.io, URLhaus, AbuseIPDB). Permissions are requested at runtime
  for the provider that is actually used.
- Ported to the Manifest V3 message display APIs (`messageDisplay.onMessagesDisplayed` /
  `getDisplayedMessages()` instead of the removed `onMessageDisplayed` / `getDisplayedMessage`); injection into the
  message view is centralized in `injectIntoMessageDisplay()`.
- `data_collection_permissions` declares the required category `personalCommunications`.
- Release packages are cleaned up through `.webextignore`; test files, `docs/`, `scripts/`, `examples/` and lockfiles
  are no longer part of the build.
- `api_gateway.js` is now loaded by the background script so the centralized request/timeout handling is used.

### Fixed

- Removed the `.gitignore` gaps and stale development leftovers from the packaged build (XPI contents).
- Pre-submit checks now fail with a non-zero exit code instead of always exiting 0.

## [1.5]

### Added

- Inline per-message banner for opt-in scanning: one-off scan of the current message and permanent opt-in for a single
  sender.
- Runtime permission flow: host access for external analysis providers is requested only when the user starts a scan
  or upload.
- Unit tests for the scanning and permission flows plus a CI workflow (`.github/workflows/ci.yml`) that runs the tests
  and `web-ext lint`.
- Store preparation: privacy policy draft (`docs/privacy_policy.md`), reviewer notes (`docs/reviewer_notes.md`),
  store listing draft (`docs/store_listing.md`) and a screenshot guide.
- Build artifact `build/thunderbird_security_antivirus-1.5.zip` attached to a draft release.

### Changed

- Scanning is disabled by default; the user opts in per message or per sender, and configures providers and API keys
  in the options page.
