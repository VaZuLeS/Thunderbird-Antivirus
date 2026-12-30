# Abnahmeprotokoll 1.27.1

Die Tabelle dokumentiert eine Auswahl aus den lokalen Tests in `test/popup-loading.test.js`. Die Tests verwenden kontrollierte Anbieterantworten. Die [Release-CI](https://github.com/VaZuLeS/Thunderbird-Antivirus/actions/runs/52653089321) prüfte die Popup-Korrektur und zwölf Upgrade- und Wiederherstellungsfälle mit Thunderbird 140.12.0 und 153.9.0 unter Linux. [Paketnachweis](audits/release-1.27.1.json)

| ID | Prüffall | Status | Nachweis |
| --- | --- | --- | --- |
| S01 | Unvollständige Hybrid-Analysis-Felder | OK | Benachbarte Berichte bleiben sichtbar |
| S02 | Später Anbieterbefund während einer erneuten Prüfung | OK | Die Schaltfläche bleibt bis zur Antwort gesperrt |
| S03 | Zwei Anhänge mit identischem Inhalt | OK | Die Rückmeldung bleibt beim richtigen MIME-Teil |
| S04 | Umgekehrte Reihenfolge der Anhänge | OK | Die Bedienelemente bleiben zugeordnet |
| S05 | Geändertes Urteil | OK | Der neue Bericht ersetzt den alten |
| S06 | Überlappende Lesevorgänge | OK | Veraltete Antworten und Fehler werden verworfen |
| S07 | Erster Schnappschuss der Quellen | OK | Kein unnötiger Austausch der Schaltflächen |
| S08 | Fehlende Zuordnung zum Anhang | OK | Bericht bleibt schreibgeschützt |
| S09 | Unlesbarer Einzelbericht | OK | Nachbarbericht bleibt verfügbar |
| S10 | Bereits übermittelter Upload ohne Zuordnung | OK | Kein erneuter Versand in sechs Sprachen |
| S11 | Isolierter Einzeltreffer bei unauffälligem Gesamturteil in einem echten Anbieterbericht | OFFEN | Kein passender Originalbericht im Vorabtest |
| S12 | Windows mit Narrator und Firmenpilot | OFFEN | Separate Abnahme ausstehend |

**Summe:** 10 OK / 0 FAIL / 0 N/A / 2 OFFEN
