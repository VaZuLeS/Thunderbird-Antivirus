---
layout: guide
lang: de
title: Entwicklungsumgebung für Thundy AV
---

# Thundy AV lokal entwickeln und prüfen

[Installation des veröffentlichten XPI](guide-de.md#installieren) · [English build commands](https://github.com/VaZuLeS/Thunderbird-Antivirus#develop-and-verify)

## Voraussetzungen und Installation

Verwenden Sie Node.js 24 ab 24.15 oder Node.js 26, npm und Python 3 für die Paketwerkzeuge. Für einen echten Clienttest ist Thunderbird 140 oder neuer erforderlich. Ein eigenes Testprofil hält Prüfdaten von Ihrer regulären Mailumgebung getrennt.

```sh
git clone https://github.com/VaZuLeS/Thunderbird-Antivirus.git
cd Thunderbird-Antivirus
npm ci
```

## Prüfungen und Paket

```sh
npm run check:docs
npm run check
npm run check:ui -- --browser /absoluter/pfad/zu/chromium
```

`npm run check` prüft Quellen, Tests, Lint und Paketinhalt. `npm run package` baut nur das verifizierte Erweiterungspaket unter `build/`. Die UI-Matrix nutzt simulierte Erweiterungs-APIs. [Prüfung mit echtem Thunderbird](THUNDERBIRD_LINUX_ABNAHME.md)

Unter Windows laufen die Dokumentationsprüfung, die Sprachprüfung und einzelne Add-on-Tests direkt in PowerShell.

```powershell
npm.cmd run check:docs
npm.cmd run check:i18n
node --test test/onboarding.test.js test/popup-loading.test.js
```

Führen Sie das vollständige `npm test`, `npm run check` und die UI-Matrix in Linux oder WSL aus. Verwenden Sie dort mit `npm ci` installierte Abhängigkeiten und für die UI-Matrix ein Chromium aus derselben Umgebung. Das Testskript setzt `NODE_PATH` mit POSIX-Syntax und die Enterprise-Testdaten der UI-Matrix benötigen POSIX-Dateisystemsemantik.

## Im Testprofil laden

1. In Thunderbird **Add-ons und Themes** öffnen.
2. Im Zahnradmenü **Add-ons debuggen** wählen.
3. **Temporäres Add-on laden** wählen und `manifest.json` im Repository öffnen.
4. Nach einem Thunderbird-Neustart das temporäre Add-on erneut laden.

Ein erster Test läuft mit einer synthetischen Mail ohne API-Schlüssel. Öffnen Sie eine Nachricht mit harmlosem Link und Anhang und prüfen Sie die Nachrichtenübersicht, den Linkdialog und **Mit Thundy speichern**. Für externe Anbieter, verwaltete Richtlinien und HTTPS-Meldungen gelten die jeweiligen Freigaben. [Datenschutz und Einstellungen](guide-de.md#anbieter-und-datenschutz) · [Python-Empfänger separat testen](python-receiver.md#test-und-thunderbird)

`npm run dev` startet die separate React-Webdemo. Das Thunderbird-XPI entsteht über `npm run package`.
