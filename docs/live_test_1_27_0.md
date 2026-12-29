# Abnahmeprotokoll 1.27.0

Am 29. Dezember 2026 bestanden 216 automatisierte Prüfungen in den sechs Testdateien für Anbieterbefunde, Quellenanzeige, Scanaufträge, Anbieterkommunikation, Sprachen und Manifest. Die Tabelle dokumentiert eine Auswahl. Die [Release-CI](https://github.com/VaZuLeS/Thunderbird-Antivirus/actions/runs/52598963985) prüfte das XPI unter Linux mit Thunderbird 140.12.0 und 153.9.0. Alle zwölf Upgrade- und Wiederherstellungsfälle bestanden. Die Anbieterantworten der CI waren simuliert. [Paketnachweis](audits/release-1.27.0.json)

| ID | Prüffall | Status | Nachweis |
| --- | --- | --- | --- |
| S01 | Hybrid-Analysis-Antworten aus Quick Scan und Overview | OK | Automatisierter API-Vertragstest |
| S02 | Erkennbare Passwort-Links werden nicht eingereicht | OK | Test mit einem einzelnen Reset-Link |
| S03 | Fehlende Scannerurteile bleiben sichtbar | OK | Teilbericht in der Quellenanzeige |
| S04 | Warnung eines einzelnen Scanners bei unauffälligem Gesamturteil | OK | Kontrollierte Testdaten zur Linkbewertung |
| S05 | Trefferzahl und Score bleiben getrennt | OK | urlscan.io mit einem bzw. zwei Treffern |
| S06 | Widersprüchliche Befunde zählen einmal je URL | OK | Kontrollierte Testdaten beider Dienste |
| S07 | Ablehnung bleibt dem betroffenen Link zugeordnet | OK | Test der aufklappbaren Details |
| S08 | Stundenlimit sperrt neue Aufträge und erlaubt Abrufe | OK | Kontingenttest für Hybrid Analysis |
| S09 | Restkontingent null entwertet keine erfolgreiche Antwort | OK | Test des Transportstatus |
| S10 | Automatische Wiederverwendung endet nach 15 Minuten | OK | Test mit kontrollierter Uhr |
| S11 | Einzelner bösartiger Scanner bei unauffälligem Gesamturteil in einem echten Anbieterbericht | OFFEN | Kein passender Originalbericht im Vorabtest. S04 verwendet kontrollierte Daten. |
| S12 | Windows mit Narrator und Firmenpilot | OFFEN | Keine Freigabe für diese Einsatzbedingungen dokumentiert. |

**Summe:** 10 OK / 0 FAIL / 0 N/A / 2 OFFEN
