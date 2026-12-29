# Datenlebenszyklus, Migration und Wiederherstellung

Das Inventar beschreibt den aktuellen Entwicklungsstand. Die älteren, unten benannten Migrationstests gelten für die jeweils geprüften Versionen.

| Daten | Speicher / Grenze | Bereinigung / Erhalt |
| --- | --- | --- |
| Einstellungen, Einwilligung, Absender-/Authserverlisten, Darstellung | browser.storage.local | explizite Änderungen; Upgrade/Neustart erteilen keine Einwilligung |
| Providerkeys | browser.storage.local, nicht zusätzlich verschlüsselt | bei Nutzeränderung; Betriebssystem-/Profilzugriff schützen |
| Nachrichten-/Analyseergebnisse und gespeicherte fertige Berichte | IndexedDB `thunderbird_av`, Version 3, Store hybridanalysis | beim Datenbanköffnen: 30 Tage, max. 1.000 Nachrichten; neue Berichte nur für passende Hash-/Submissionidentität |
| Inhaltsnachweis für gespeicherte Anhangreputation | SHA-256 und Bytelänge der tatsächlich gelesenen, unentschlüsselten Nachricht im selben lokalen Berichtscache | verwendet dieselbe Aufbewahrung und Cachelöschung wie der Befund |
| Quellenansichten | pro Nachricht bis zu 64 Momentaufnahmen oder 1 MiB im Quellenarchiv | bei erreichter Grenze bleiben neue Quellenansichten in der laufenden Sitzung; die bisherige Historie bleibt erhalten |
| Linkentscheidungen und Entscheidungssnapshots | `browser.storage.local` im Standardbetrieb. Bei eigener Aufbewahrung IndexedDB `thundy-link-audit` mit separater Profilkennung | Standard 30 Tage, 2.000 Datensätze und 2 MiB. Eigene Frist und Höchstzahl sind getrennt einstellbar oder unbegrenzt. Explizite Löschung separat vom Cache. |
| Aktivierte Firmenmeldungen | lokale Sendewarteschlange und optionaler HTTPS-Empfänger der IT | bis zu 100 Meldungen für höchstens 24 Stunden in Thunderbird; Widerruf löscht die Warteschlange. Der [Python-Empfänger](python-receiver.md#betrieb-und-meldungsinhalt) hat eigene SQLite- und SMTP-Fristen. |
| Reputationscaches und Interaktionssessions | Arbeitsspeicher, ExpiringMap | TTL/Größenlimits; Prozessende löscht nur Memoryzustand, nicht die gespeicherte offene Entscheidung |
| JSON/CSV-Export | vom Nutzer gewählte Downloadablage | keine automatische Extensionlöschung; SHA-256 ist Prüfsumme, keine Signatur |
| Profilbackup | explizite Sicherungsablage | enthält ggf. Keys/Nachrichten; geschützt aufbewahren und nach eigener Frist löschen |
| React-Webdemo | eigener Browser-localStorage | nur Simulation; historische Demodaten werden nicht als echte Thunderbirdentscheidungen übernommen |
| Node-Enterprise-Journale/Reviews | explizites lokales Datenverzeichnis, eigener Lebenszyklus | unverändert separate Node-Werkzeuge; STAGED ist keine SEALED-/Löschfreigabe |

## Migration und Grenzen

Die Wiederaufnahme der fertigen Berichte ändert das bestehende IndexedDB-Schema nicht. Zusätzliche Reportfelder sind optional. Bestehende Audit-IDs, Versionen, URLs und scoreAtDecision/verdictAtDecision/providerAtDecision bleiben erhalten. Anzeigen übersetzen Statuscodes, die Exportwerte bleiben maschinenlesbar und unverändert. Nachträgliche Bewertungen dürfen nicht als damalige Entscheidungsgrundlage erscheinen.

Ein vor einem Prozessverlust gespeichertes PENDING bleibt offen. Ein Crash zwischen nativer Öffnungsannahme und erfolgreicher Auditbestätigung lässt sich nicht sicher rückwirkend auflösen. Der Code wiederholt keine Öffnung, nur weil ein Abschluss fehlt. Ein Quoten-/Commitfehler bleibt sichtbar. Bereits bestätigte Daten sind in den realen Linux-Profiltests erhalten geblieben; daraus folgt keine Garantie bei Strom-/Datenträgerausfall.

Die Zeitgrenzen lokaler Analyse- und Auditdaten werden beim jeweiligen Zugriff angewandt. Bei zurückgestellter Systemzeit kann ein in der Zukunft liegender Datensatz länger innerhalb der Altersgrenze erscheinen.

## Unterstützter geprüfter Rückweg

Vor einem Paketupgrade Thunderbird sauber beenden und das vollständige eigene Profil in eine geschützte Ablage sichern. Den Pfad über Thunderbirds Profilinformationen bestimmen; keine pauschalen Benutzerpfade voraussetzen. Kein konsistentes Backup aus einem schreibenden Profil versprechen.

Der isolierte Prüflauf installiert 1.24.2 dauerhaft, erzeugt echte Entscheidungen, beendet Thunderbird sauber, sichert sein eigenes Testprofil und aktualisiert auf 1.24.3. Nach Neustart-/Crashprüfungen wird der Testprozess erneut sauber beendet und **nur dieses Testprofil** durch die Sicherung ersetzt. 1.24.2 und die ursprünglichen Storagewerte/Datensätze werden überprüft.

Das ist ein Backup-Restore, kein allgemein unterstützter In-place-Downgrade und kein Merge neuerer Daten. **Nach der Sicherung entstandene Ereignisse sind außerhalb dieses Snapshots.** Diese bei Bedarf vor dem Rückweg separat exportieren; kein verlustfreies automatisches Zusammenführen behaupten. Normale Anwenderprofile werden vom Runner nicht berührt.

```sh
python3 tools/thunderbird-live.dev.py \
  --thunderbird /absolute/path/to/thunderbird-bin --xvfb /absolute/path/to/Xvfb \
  --xpi build/thundy_av_email_scanner_for_thunderbird-1.24.3.zip \
  --previous-xpi /absolute/path/to/verified-1.24.2.xpi \
  --restart-check --crash-check --restore-check \
  --out /absolute/path/to/new-empty-result-directory
```

Automatische Updateverteilung benötigt zusätzlich einen echten Distributionskanal, dessen angebotene Version und tatsächlich installierte Aktualisierung nachgewiesen werden. Diese Teilprüfung wird nicht aus dem manuellen Paketupgrade abgeleitet.

## Ergänzende Untersuchung für die unveröffentlichte 1.24.4

Der [Identitätsvertrag und native Nachweis](IDENTITAET_ANALYSEBEFUNDE.md) vom 3. November 2026 unterscheiden Laufzeit-Locator, Inhalt, Vorkommen, Befund und Entscheidung. Numerische Nachrichten-IDs sind nicht dauerhaft; ein ungefilterter Rohdaten-Hash ändert sich bereits durch lokale Statusheader. Der experimentelle Vergleich des Prüfrunners ist keine produktive Migration. Bestehende Lebenszyklusregeln werden dadurch nicht verändert, Altbestände nicht neu zugeordnet oder zusätzlich gelöscht.

Der anschließende [Quellenhistorien-Schritt](QUELLENHISTORIE_ZUORDNUNG.md) ergänzt `analysisSourceSnapshots` mit höchstens 64 UUID-Kontextständen und 1 MiB Snapshotdaten je Headercacheeintrag. Alte Quellenfelder bleiben unverändert. Bei Kapazitäts-/Commitfehler wird eine neue Speicherung sichtbar abgewiesen; ältere Stände werden dafür nicht automatisch gelöscht. Der gesamte Headercache unterliegt weiterhin der vorhandenen 30-Tage-/1.000-Einträge-Bereinigung und expliziten Cachelöschung.

Die folgende [Protokollhistorie](PROTOKOLLHISTORIE.md) ergänzt `analysisReportArchive` mit höchstens 128 Ressourcenrevisionen und 2 MiB Archivdaten im selben Headercacheeintrag. Die fünf ersetzenden Produktwriter archivieren vorhandene Protokolle und Submissionmetadaten atomar vor dem Austausch; bei Überschreitung oder Commitfehler bleibt der frühere Stand erhalten. Sie erfassen höchstens 4 MiB aufgezeichnete aktuelle Ressourcen je geschütztem Zugriff. Diese Bereiche können ebenfalls URLs, Hashes und Providerdetails enthalten und bleiben ausdrücklich Teil der bestehenden Cachebereinigung/-löschung und eines vollständigen Profilbackups. Das ist kein unabhängiges unveränderliches Archiv; dauerhafte Vorkommensbindung, allgemeine Retention und Migration bleiben offen.

Der [lokale Quellenbericht AVN-011](QUELLENEXPORT.md) erstellt nur auf ausdrücklichen Wunsch eine minimierte JSON-Datei aus aufgezeichneten Metadaten. Eine Vorschau lebt ausschließlich in der geöffneten Seite und wird bei relevanten Änderungen, Cachelöschung oder Seitenende verworfen. Der Dateidownload wird vor seiner Anforderung erneut abgeglichen. Eine bereits angenommene Downloadanforderung oder gespeicherte Datei wird durch spätere Cachelöschung nicht entfernt. Der Bericht enthält genaue Zeitpunkte und Bewertungen, jedoch keine Ressourceninhalte, Rohprotokolle oder internen Kennungen; separat schützen und löschen.

## Ergänzende native Abnahme am 10. November 2026

Die [Speicherabnahme für Kandidat 1.25.4](SPEICHERABNAHME_2026_11_10.md) ergänzt echte Alters-/Kapazitätsgrenzen, einen nach erfolgreichem Schreibrequest abgebrochenen Commit, Audit-/Cachetrennung und Profilrestore mit separater Sicherung neuerer Ereignisse. Der lokale IMAP-Server bleibt außerhalb des Profilrestores. Keine zusätzliche Löschpolitik und keine allgemeine Identitäts- oder Datenträgergarantie.

Die [Fortführung zum Speicherwiederanlauf](SPEICHERWIEDERANLAUF_2026_11_10.md) ergänzt einen belegten Verbindungsfehlerpfad und native Parallelitätsprüfungen, ohne die Aufbewahrungsregeln zu verändern.


## Optionale API-Diagnose ab 1.25.7

Die standardmäßig ausgeschaltete Diagnose speichert keine Rohantworten in IndexedDB, browser.storage oder im Audit. Die Aktivierung wird in der administrativ geschützten Sicherheitskonfiguration gespeichert; die bereinigten Einträge liegen nur im Hintergrund-Arbeitsspeicher (100 Einträge / 1 MiB, höchstens eine Stunde; ablaufende laufende Tickets separat begrenzt). Ausschalten oder Leeren invalidiert auch verspätete Antworten. Aufzeichnungen gehen beim Hintergrundneustart verloren. Exportierte Dateien sind eigenständige Kopien und müssen gesondert gelöscht werden. Historische Anbieterbefunde und Nutzerentscheidungen bleiben unverändert. [Umfang, Bedienung und Grenzen](API_DEBUGMODUS_1_25_7.md).

Im Entwicklungskandidaten 1.25.9 ergänzt die [eigene Diagnoseansicht](API_DIAGNOSEANSICHT_1_25_9.md) gruppierte Abläufe. Abgeschlossene Operationen, laufende Tickets und Ereignisse teilen sich das begrenzte serialisierte Budget. Leeren/Ausschalten invalidiert Aufzeichnungen und benachrichtigt offene Betrachter. Die eigentlichen Analysebestände und historischen Linkentscheidungen werden dabei nicht gelöscht.

## Lokaler Verlauf von urlscan.io und Hybrid Analysis

Bei Nachrichtenprüfungen zeichnet Thundy die Schritte beider Dienste lokal in der separaten IndexedDB-Datenbank `thundy-analysis-journal` auf. Die Fachansicht zeigt die letzten 100 Ereignisse der aktuellen Sitzung. Im Popup lassen sich unter **Fachansicht → Prüfabläufe** gespeicherte Durchläufe auswählen und in Seiten zu 100 Ereignissen lesen. Die Aufzeichnung funktioniert unabhängig vom optionalen API-Debugmodus. Sie ändert keine Übertragungsfreigaben.

Die Einträge enthalten Zeitstempel, Dienst, einen festen Teil des API-Pfads, Vorgangs- und Ressourcenreferenzen, Wartezeiten, HTTP-Status, ausgewählte Antwortfelder und Bewertungssignale. Thundy speichert hier weder Zugangsdaten noch vollständige Anfragen, Ziel-URLs oder Nachrichteninhalte. Die gefilterte Antwort kennzeichnet ausgelassene Felder, gekürzte Listen und ersetzte Zeichenketten. Ein gespeicherter Prüfverlauf kann sensible Befunde enthalten und gehört zum Thunderbird-Profil.

Thundy liest die unveränderten Nachrichtenbytes lokal ohne Entschlüsselung und bildet daraus einen Inhaltsnachweis. Ein Hash bindet diesen an die verfügbare Konto-, Ordner- und Nachrichtenkennung. Bei geänderten Rohdaten oder nach einem Ordnerwechsel kann eine ältere Aufzeichnung daher nicht mehr zugeordnet werden. Fehlt der Nachweis, bleibt die Live-Auswertung verfügbar. Das Archiv meldet die Lücke. Frühere Analysen aus der Zeit vor Einführung des Verlaufs lassen sich nicht rekonstruieren.

**Einstellungen → Daten & Werkzeuge → Prüfabläufe** zeigt den Speicherverbrauch und erlaubt das Ändern der Grenze sowie das Löschen einzelner Durchläufe anhand von Zeitpunkt und Kennung. Standardmäßig beträgt das Budget 64 MiB für die serialisierten Einträge einschließlich eines Zuschlags für Metadaten. Der Platzbedarf auf dem Datenträger kann durch Datenbankindizes abweichen. Die Altersgrenze des Berichtscaches gilt für dieses Archiv nicht.

Bei Erreichen des Budgets pausiert die Speicherung. Bereits gespeicherte Durchläufe bleiben erhalten. Nach dem Freigeben von Platz oder dem Erhöhen des Limits werden neue Ereignisse wieder gespeichert. Ausgelassene Ereignisse werden nicht nachgetragen. **Cache leeren** löscht auch das gesamte Archiv. Das Leeren der optionalen API-Diagnose betrifft nur deren Arbeitsspeicher.
