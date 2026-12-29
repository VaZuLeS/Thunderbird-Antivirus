---
layout: guide
lang: de
title: Dokumentation auf Deutsch
---

# Thundy AV — Dokumentation

[English](guide-en.md) · [Downloads und weitere Sprachen](index.html)

- [Einrichten und E-Mails prüfen](#einrichten-und-e-mails-pruefen)
- [Thunderbird im Unternehmen betreiben](#thunderbird-im-unternehmen-betreiben)
- [Sicherheitsvorfälle untersuchen](#sicherheitsvorfaelle-untersuchen)
- [Support, Entwicklung und Versionsnachweise](#support-und-entwicklung)

<a id="einrichten-und-e-mails-pruefen"></a>

## Einrichten und E-Mails prüfen

### Installieren

Thundy AV ist eine Erweiterung für Thunderbird ab **140**. Laden Sie auf der [Downloadseite](index_de.html) das freigegebene XPI und die zugehörige Datei `SHA256SUMS.txt` herunter. Vergleichen Sie die Prüfsumme mit der XPI-Datei. Öffnen Sie in einem Testprofil den Add-ons-Manager und wählen Sie **Add-on aus Datei installieren**. Die Downloadseite nennt den Signaturstatus der Version.

Der Einrichtungsassistent führt durch die Sprache, den Linkschutz und die optionale Anbieteranalyse. Die lokale Prüfung funktioniert ohne Schlüssel. Für Darstellung und Informationsdichte gibt es Einstellungen für Hell, Dunkel, Thunderbird-Theme und die einfache oder erweiterte Ansicht.

### Erster Test ohne API-Schlüssel

1. Lassen Sie im Assistenten den Linkschutz eingeschaltet und wählen Sie **Mit lokalen Prüfungen abschließen**.
2. Laden Sie die [Beispielmail](thundy-test.eml) herunter. Öffnen Sie die EML-Datei in Thunderbird oder ziehen Sie sie in einen lokalen Ordner Ihres Testprofils und öffnen Sie dort die Nachricht.
3. Klicken Sie auf den Testlink. Der Thundy-Dialog zeigt die Zieladresse und hält die Browserübergabe bis zu Ihrer Entscheidung an. „Es liegen keine Ergebnisse aus URL-Scans vor“ beschreibt den Stand der externen Prüfung. Beenden Sie den Versuch mit **Abbrechen**. Im Linkprotokoll sehen Sie den abgebrochenen Versuch.
4. Wählen Sie in Thundys Anhangsansicht **Mit Thundy speichern**. Bei aktiviertem Anhangschutz richtet sich die Anzeige nach Ihrer Schutzregel. Der Anhangschutz gilt für Thundys eigene Öffnen- und Speichern-Aktionen.

### Schutz im Mailalltag

- Die Nachrichtenübersicht zeigt den Befund und den aufklappbaren [lokalen Score mit Einzelpunkten](LOCAL_SCORE.md#deutsch). Unter **Prüfdetails** stehen Prüfumfang und Anbieterbefunde. In der Ressourcenansicht lassen sich Erkennungen nach Familie, Kategorie, Marke oder Signatur gruppieren.
- Der Linkdialog zeigt den Schweregrad, den Stand der URL-Scans und vorliegende Bedrohungskategorien, Marken und Malware-Familien. Unter **Fachansicht** lassen sich die verfügbaren Anbieterbelege und die Einzelpunkte der lokalen Bewertung aufklappen. Für Anhänge verwenden Sie **Mit Thundy öffnen** oder **Mit Thundy speichern**.
- Unter **Administration und Schutz** können Sie auf laufende Scans warten lassen, direkte Öffnungen unterhalb einer Schwelle erlauben und das Linkprotokoll auch ohne feste Höchstzahl aufbewahren. „Öffnung automatisch angefordert“ protokolliert, dass Thunderbird die automatische Anfrage angenommen hat. Bei aktivierten Firmenmeldungen verbindet die Ereignis-ID das lokale Protokoll mit dem Vorfall.

### Anbieter und Datenschutz

Anbieter werden einzeln in den Einstellungen eingerichtet und können mit gespeichertem Schlüssel pausiert werden. Die dort verlinkten Anleitungen erklären die Schlüsselvergabe. Hybrid Analysis und VirusTotal prüfen Dateihashes, URLhaus bewertet Domains und AbuseIPDB oder VirusTotal prüfen öffentliche IP-Adressen. Hybrid Analysis und urlscan.io können zusätzlich vollständige Links untersuchen.

Ab Version **1.26.3** können automatische Prüfungen abhängig vom Modus, von der Einwilligung und von der Hostfreigabe Hashes, Domains und öffentliche IPs abfragen. Anhänge und als sensibel erkannte Links benötigen eine Einzelfreigabe. Unter „Maximal“ können Sie die automatische Übermittlung anderer vollständiger URLs für Hybrid Analysis und urlscan.io getrennt aktivieren. Beide Optionen sind standardmäßig aus. Bereits angenommene Anbieteraufträge lassen sich anhand ihrer Kennung weiter abfragen. Die [Datenmatrix](privacy_policy.md#deutsch) beschreibt die übertragenen Daten und die lokale Aufbewahrung. Die [Scanmodi im Detail](AUTOMATISCHE_PRUEFUNGEN.md) erklären außerdem, was bei vollem Quellenarchiv angezeigt wird.

## Thunderbird im Unternehmen betreiben

1. [Thunderbird und `policies.json` einrichten](UNTERNEHMENSRICHTLINIE.md). Die IT kann Links und Anhänge getrennt steuern und Sicherheitsmeldungen für einen internen HTTPS-Endpunkt freigeben.
2. [Python-Empfänger installieren und konfigurieren](python-receiver.md). Der eigenständige Server speichert Meldungen in SQLite und verschickt sie per SMTP an ein konfigurierbares Postfach.
3. [Testereignis und E-Mail-Zustellung prüfen](python-receiver.md#test-und-thunderbird). Dieselbe Ereignis-ID verbindet Thunderbird, Empfängerstatus und E-Mail. Feldumfang und Berichtsreferenzen stehen im [Meldevertrag](UNTERNEHMENSRICHTLINIE.md#https-empfänger-und-einrichtung).

<a id="sicherheitsvorfaelle-untersuchen"></a>

## Sicherheitsvorfälle untersuchen

1. Ermitteln Sie in der Meldung den betroffenen Link oder Anhang. Prüfen Sie in der Fachansicht, welcher Anbieter den Befund welchem Objekt zugeordnet hat. Vergleichen Sie Anbieterurteil, Kategorie, Marke oder Malware-Familie und öffnen Sie einen vorhandenen Bericht.
2. Lesen Sie die [lokale Rechnung mit Zwischensummen](LOCAL_SCORE.md#beispiel-lokaler-score) und prüfen Sie, welche Firmenregel zur Entscheidung geführt hat. [Vertrauenswürdige Authentifizierungsserver einrichten](LOCAL_SCORE.md#authserv-id-einrichten) · [MITRE ATT&CK und ARC](LOCAL_SCORE.md#standards-und-kontext)
3. Suchen Sie die [Ereignis-ID vom Linkprotokoll bis zum Postfach](python-receiver.md#ereignis-verfolgen). Prüfen Sie mit einem [Pilotdurchlauf](python-receiver.md#meldekette-im-pilot), ob das System erlaubte, gewarnte und blockierte Testversuche wie vorgesehen verarbeitet.

## Support und Entwicklung

- [Support und häufige Fragen](support_faq.md) · [Aufbewahrung, Löschung und Migration](DATENLEBENSZYKLUS.md)
- [Entwicklungsumgebung](quickstart.md) · [Architektur und Prüfkommandos im Repository](https://github.com/VaZuLeS/Thunderbird-Antivirus#develop-and-verify)
- [Veröffentlichter Stand und Prüfnachweise](AKTUELLER_PRODUKTSTAND.md) · [Release-Historie](https://github.com/VaZuLeS/Thunderbird-Antivirus/releases)

Die React-Demo simuliert Entscheidungen im Browser. Die optionalen Node-Werkzeuge bearbeiten lokale Enterprise-Daten. Der Python-Empfänger ist der eigenständige Dienst für HTTPS-Meldungen und SMTP-Zustellung.
