# Abnahmeprotokoll 1.26.4

| ID | Prüffall | Status | Nachweis |
| --- | --- | --- | --- |
| S01 | Unabhängiger Checkout und Paket mit SHA-256 | OK | Kandidat aus dem Test-Commit unterhalb der Tabelle |
| S02 | Unveränderte Linkansicht liest keine Anbieterdetails erneut | OK | Regressionstest mit Zähler für Speicherlesevorgänge |
| S03 | Später Treffer und Nachrichtenwechsel | OK | Regressionstests mit gebundenen Anbieterbefunden |
| S04 | Abruflimit und vertrauliche URL | OK | Synthetische Prüfung vorhandener Auftragskennungen |
| S05 | Zwischensumme je lokal angewendeter Regel | OK | Formelsumme und Score-Regressionen |
| S06 | Vertrauenswürdige Authentifizierung und ARC | OK | RFC-Statuswerte und unveränderter Punktebeitrag im Test |
| S07 | Linkprotokoll mit 100.000 Einträgen und Neustart | OK | Thunderbird 140 ESR. Zeitfilter, älteste ID, gleiche Zeitstempel, Abbruch, paralleler Schreibzugriff und gefilterter Export geprüft |
| S08 | Öffnungsdialoge und HTTPS-/SMTP-Meldekette | OK | Thunderbird 140 ESR und 160 mit erzwungenen Gecko-Farben, Tastatur, 200 Prozent und Theme-Wechsel. Ereignis-ID im Protokoll, in der HTTPS-Quittung und SMTP-Message-ID abgeglichen |
| S09 | Windows-Kontrastdesign und Narrator bei 200 Prozent | OFFEN | Das Windows-Einstellungsfenster war für die Kontrastprüfung nicht stabil verfügbar. Die Narrator-Ausgabe wurde nicht verifiziert. Der Gecko-Kontrasttest steht unter S08 |
| S10 | Firmenpilot mit produktiver IT | OFFEN | Die unter S08 geprüfte Kette verwendet synthetische Meldungen und einen lokalen Testempfänger. Die Empfängerhandbücher enthalten den Testablauf für den Firmenpilot |
| S11 | Upgrade, Prozessabbruch und Wiederherstellung | OK | Thunderbird 140.0 ESR mit veröffentlichtem 1.26.3 und dem Kandidaten. Zwei getrennte Läufe für Protokollzustände und verwaltetes Profil, siehe unten |
| S12 | Alle 24 Sprachkataloge und neue Fachansicht | OK | Katalogprüfung, gezielter Anzeige-Test mit gebundenen und fremden Technik-IDs sowie Browserprüfungen in Hell und Dunkel bei 200 Prozent |
| S13 | Ereignisabfrage und Wegweiser in Deutsch und Englisch | OK | Zehn Python-Tests für den Empfänger, 589 lokale Dokumentationslinks und 64 gerenderte Sprungmarken auf acht Jekyll-Seiten |
| S14 | Nachweis zur Befundzuordnung in lokalen Ordnern und IMAP | OK | Native mbox- und Loopback-IMAP-Proben für Kopie, Verschieben und doppelte Message-ID. Der Befund ist im Folgeentwurf dokumentiert |

**Summe:** 12 OK / 0 FAIL / 0 N/A / 2 OFFEN

Der Ausgangsstand ist im unabhängigen Test-Checkout als Commit `49fb98b43e62a6f401653a0b76e831e4a1239361` gesichert. Das geprüfte XPI 1.26.4 stammt aus Commit `0ebae46b45b5da2e4c0790e7c2ece2f53d8c10dd` und hat die SHA-256-Prüfsumme `57e1abab33938078cc198fe9f2f8f4ef9c9068d07bd96b7db0bf44630f406786`. Quell- und Paketprüfung sowie 1.414 automatisierte JavaScript-Tests waren erfolgreich.

## Wiederherstellung mit Thunderbird 140.0 ESR

Veröffentlichtes Ausgangs-XPI 1.26.3 mit SHA-256 `57ecec4d21789c5459022dc751b5e9249953d2bbe645dba1182628b69b796f55`. Der Paketbau aus dem isolierten Checkout ergab erneut exakt das oben genannte Kandidaten-XPI.

- **Protokollzustände.** Ein kleines Testprofil behielt Einstellungen und Protokoll nach dem Upgrade und zwei erzwungenen Prozessabbrüchen. Der zweite Abbruch erfolgte bei offenem Linkdialog. Der Versuch blieb `PENDING` ohne Entscheidung und ohne erneute Browserübergabe. Die saubere Sicherung stellte anschließend den vorigen Versions- und Datenstand des Profils wieder her. Toolbar-Popup und nativer Dateiauswahldialog waren aus dieser gezielten Wiederherstellungsprobe ausgeklammert.
- **Verwaltetes Profil.** Eine temporäre `policies.json` mit Revision 7, dunkle und kompakte Darstellung, eine über den echten Linkschutz erzeugte offene Meldung und 100.002 Protokolleinträge waren nach Upgrade, regulärem Neustart und erzwungenem Prozessabbruch vorhanden. Dieselbe Meldungs-ID blieb in der Warteschlange. Die älteste Test-ID blieb lesbar. Beim Zurückspielen der Sicherung lief wieder 1.26.3 mit demselben Datenstand. Der loopback-gebundene Empfänger war nach Anlegen der Testkonfiguration für die Wiederherstellungsprobe abgeschaltet.
- **Befundzuordnung.** Die native Untersuchung für lokale Ordner und Loopback-IMAP mit demselben XPI steht im [Entwurf zur Befundzuordnung](IDENTITAET_FOLGEVERTRAG_2026_11_09.md).

## Veröffentlichtes Paket

Die Release-CI prüfte das veröffentlichte XPI mit SHA-256 `2188f253061f7e7a9431b224dfd70d45b971f4515abbf97f589df79e4ce1aa35` in 12 Upgrade- und Profilwiederherstellungsfällen mit Thunderbird 140.12.0 und Thunderbird 153.8.0. Der Downloadabgleich bestätigte alle vier Dateiprüfsummen und den Tag-Commit. Die native Linux-CI prüfte außerdem die gefilterte Inline-Dienstanzeige und den persistent sichtbaren Fortschritt. [Release-CI](https://github.com/VaZuLeS/Thunderbird-Antivirus/actions/runs/48133505839) · [Downloadnachweis](audits/release-1.26.4.json)
