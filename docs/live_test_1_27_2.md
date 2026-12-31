# Abnahmeprotokoll 1.27.2

Die [Release-CI](https://github.com/VaZuLeS/Thunderbird-Antivirus/actions/runs/52891785684) dokumentiert die Paketabnahme. [Geprüfte Release-Dateien](VEROEFFENTLICHUNG_1_27_2.md)

Die lokalen Tests in `test/queue.test.js` verwenden eine echte IndexedDB mit synthetischen Anbieterantworten. `test/scan-jobs.test.js` prüft die erneute Zuordnung zur Quelle. Der Offline-Test in `tools/queue-smoke.dev.py` verwendet ein separates Profil mit Thunderbird 162.0 unter Windows.

| ID | Prüffall | Status | Nachweis |
| --- | --- | --- | --- |
| Q01 | Gleichzeitige Aufrufe bei HTTP 429 | OK | Nur die erste Anfrage erreicht den simulierten Anbieter |
| Q02 | Sperre über mehrere Fenster | OK | Im neuen Fenster erfolgt vor Ablauf kein Versand |
| Q03 | Andere Anbieter | OK | VirusTotal bleibt bei einer urlscan.io-Sperre erreichbar |
| Q04 | Lange Fristen | OK | Die längere der beiden gemeldeten Fristen bleibt erhalten |
| Q05 | Automatik | OK | Der Bericht wird einmal nachgeholt, die URL wartet auf Freigabe |
| Q06 | Wiederholungsgrenze | OK | Nach drei Fehlern ist die nächste Prüfung manuell |
| Q07 | Widerruf und Quellenwechsel | OK | Keine erneute Übermittlung |
| Q08 | Aufbewahrung | OK | Nach Fristablauf verschwinden Abschluss und Verlauf, offene Vorgänge bleiben |
| Q09 | Thunderbird-Zugänge | OK | Einstellungen, Popup und Symbolleiste öffnen denselben Tab |
| Q10 | Thunderbird-Einstellungen | OK | Fünf Anbieter, gespeicherte Frist und aktiver Alarm |
| Q11 | Windows mit Narrator und Firmenpilot | OFFEN | Separate Abnahme ausstehend |

**Summe:** 10 OK / 0 FAIL / 0 N/A / 1 OFFEN
