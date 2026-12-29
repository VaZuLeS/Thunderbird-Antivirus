# Aktive CI, Kandidatengate und Veröffentlichung

Aktiv sind die Dateien unter `.github/workflows/`. `docs/ci/ci.yml` und `docs/ci/release-publish.yml` sind Referenzkopien. `docs/ci/release.yml` verweist auf den manuellen ATN-Prüfweg.

1. `ci.yml` prüft frisches `npm ci`, Webdemo, Quellen, Tests, gefiltertes Lint und Paketinhalt. Sechs Browserjobs prüfen synthetische UI-APIs. Der echte Linux-Thunderbird-Job installiert das gehashte GitHub-XPI 1.24.4 und den Kandidaten in isolierten Sprachprofilen und prüft Neustart, Prozessverlust und Profilbackup-Restore.
2. Der nachgelagerte Kandidatenjob lädt **dieselben Paketbytes** und alle Reports. `candidate-evidence.js` verlangt in sechs Sprachen echte Upgrade-/Crashberichte mit passendem Pakethash sowie vollständige Browserberichte mit passendem Quellfingerprint. `npm run goal -- --candidate` prüft zusätzlich Quellen/Tests/Lint/Paket und einen sauberen paketwirksamen Arbeitsbaum. Er baut das Paket nicht nochmals.
3. `release.yml` wird durch einen neuen `v*`-Tag gestartet und ruft denselben CI-Workflow auf. Erst nach dessen Erfolg werden Kandidat und Evidenz geladen, Tag/Version geprüft und die getesteten Bytes als XPI bereitgestellt. Es gibt keinen nachträglichen Neubuild.
4. `publish-release.js` legt einen fehlenden Release an. Existiert er, werden Metadaten und beide Assets heruntergeladen und byteweise über SHA-256 verglichen. Gleiche Dateien bleiben unverändert, Abweichungen oder unklarer Zugriffsstatus brechen ab. Veröffentlichte Assets werden nicht überschrieben.

Die CI-Konfiguration kann lokal auf Syntax und die Gate-/Publikationslogik mit Testdoubles geprüft werden. Ein erfolgreicher GitHub-Lauf muss nach Übernahme der Änderungen separat nachgewiesen werden. Aktuelle lokale Berichte ersetzen diesen Remote-Lauf nicht.

## Lokal

```sh
npm ci
npm run check:web
npm run check
npm run check:ui -- --browser /absolute/path/to/chromium
# Echte Clientberichte separat erzeugen, siehe NATIVE_ABNAHME_2026-11.md.
node scripts/candidate-evidence.js --write /path/to/live /path/to/ui
npm run goal -- --candidate
```

Ohne `--candidate` wird zusätzlich ein passender Release-Tag verlangt. `--no-commands` zeigt C1–C4 ausdrücklich als übersprungen und kann keine vollständige GO-Freigabe erzeugen. Die lokale Kandidatenevidenz liegt unter `docs/audits/candidate-<version>.json`; jede paketwirksame Änderung macht sie ungültig. Ein neuer ZIP-Container mit anderen Bytes braucht neue pakethashgebundene Liveberichte.

## ATN und automatische Updates

ATN-Listung, Paketinhalt, Signaturstatus und das Update im Client werden separat abgenommen. Thunderbird verlangt beim üblichen Add-on-Build keine Paketsignatur und verwendet standardmäßig ATN-Updateendpunkte. [Thunderbird-Buildkonfiguration](https://searchfox.org/comm-central/source/mail/moz.configure#50) · [Update-Voreinstellungen](https://searchfox.org/comm-central/source/mail/app/profile/all-thunderbird.js#642-646)

Am 13. Dezember 2026 lieferte der öffentliche ATN-v4-Katalog DKIM Verifier 6.4.0 und QuickFolders 6.19.1. Die SHA-256-Werte beider XPI-Dateien stimmten mit dem Katalog überein. Beide ZIP-Verzeichnisse waren frei von `META-INF`-Einträgen. Der öffentliche Thundy-Lookup nach Slug und Manifest-ID lieferte HTTP 404. Der öffentliche v5-Lookup für DKIM Verifier lieferte ebenfalls HTTP 404. Der Befund betrifft den öffentlichen Katalog. [DKIM Verifier](https://addons.thunderbird.net/api/v4/addons/addon/dkim-verifier/) · [QuickFolders](https://addons.thunderbird.net/api/v4/addons/addon/quickfolders-tabbed-folders/)

1. Mit Maintainerzugang das bereits abgenommene XPI anhand seiner SHA-256-Prüfsumme auswählen und diese Datei im gewählten ATN-Kanal einreichen. Die frühere Aufrufvorlage `web-ext sign --source-dir` baut ein neues Archiv und eignet sich für diese Einreichung erst nach gesonderter Abnahme.
2. Nach Freigabe die XPI-Datei aus ATN herunterladen und mit dem eingereichten XPI vergleichen. Der Vergleich prüft alle Nutzdateien byteweise und gibt Add-on-ID, Version, beide Archiv-Prüfsummen und vorhandene Signatur-Metadatendateien aus. Eine Signaturbehauptung erfordert zusätzlich den tatsächlichen Signaturstatus.
3. In einem isolierten Thunderbird-Profil die vorherige ATN-Version mit Einstellungen und Testprotokoll installieren. Bei aktivierten automatischen Add-on-Updates den Versionswechsel über ATN beobachten und danach Einstellungen, Protokoll und Einwilligungen kontrollieren. Die Abnahme erfasst Ausgangs- und Zielversion, Prüfsummen, Thunderbird-Version und Updatequelle. [Thunderbird-Add-ons aktualisieren](https://support.mozilla.org/en-US/kb/thunderbird-add-ons-faq)

```sh
python3 scripts/reproducible-package.py --compare-atn /pfad/zum/eingereichten.xpi /pfad/zum/atn-download.xpi
```

Thundys aktuelles Manifest verwendet Thunderbirds Standardquelle. Am 13. Dezember 2026 lieferten beide öffentlichen Updateendpunkte für Thunderbird 162.0 und Thundy 1.26.3 keine Version mit Download. Die Kontrollanfrage für DKIM Verifier 6.3.0 lieferte auf beiden Endpunkten das Update 6.4.0. Ob ein von GitHub installiertes Thundy-XPI nach der Listung Updates über ATN erhält, wird mit dieser Installationsquelle separat geprüft.

Der lokale Nachweis deckt die automatische Installation von 1.26.4 über Thunderbirds Hintergrundprüfung, die Ablehnung einer falschen Prüfsumme und den Datenerhalt nach einem Neustart ab. Die Prüfung verwendet eine isolierte HTTPS-Quelle. [Abnahmeprotokoll und Prüfkommando](../live_test_1_26_4.md#automatisches-add-on-update-über-lokales-https)
