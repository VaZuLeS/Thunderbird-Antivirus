# urlscan.io: Kontingente und nachvollziehbare Wartezeiten

Thundy unterscheidet Einreichungen, Ergebnisabrufe und Suchanfragen im Verlauf. Meldet urlscan.io ein erschöpftes Kontingent, setzt Thundy alle drei Vorgangsarten für diesen Anbieter aus. Andere Anbieter können unabhängig weiterarbeiten. Die vorhandenen Regeln für Einwilligung, Berechtigungen, Datenschutzstufe und Ressourcenbindung bleiben vor jedem Versand verbindlich.

## Verarbeitung

Das Anbieterregister beschreibt feste Aktionskennungen für öffentliche, nicht gelistete und private Einreichungen sowie Ergebnisabruf und Suche. Die tatsächlichen urlscan-Einreichungen der Erweiterung bleiben `unlisted`; die zusätzlichen Kennungen erlauben die korrekte Einordnung gemeldeter Kontingente und aktivieren keine weiteren Übertragungsarten. Die dokumentierten Aktionsheader dürfen eine Einreichung dem tatsächlich gemeldeten Sichtbarkeitskontingent zuordnen. Sie dürfen daraus kein Ergebnis- oder Suchkontingent machen.

Der Transport berücksichtigt `Retry-After` und die dokumentierten `X-Rate-Limit-*`-Header: Action, Scope, Window, Limit, Remaining, Reset und Reset-After. Null verbleibende Anfragen sind ein gültiger Wert. Bei erschöpftem Kontingent werden gültige Warteangaben zusammengeführt und die längste Wartezeit verwendet. Ohne brauchbare Angabe gilt bei HTTP 429 zunächst eine Minute. Bei wiederholten Sperren verlängert Thundy die lokale Wartezeit. Gültige vom Anbieter gemeldete Fristen haben Vorrang, auch wenn sie länger als einen Tag dauern.

## Prüfwarteschlange

Der gemeinsame Transport prüft die Sperre direkt vor dem Versand. Aufrufe für denselben Anbieter werden über die Fenster hinweg nacheinander bearbeitet. Eine bereits übermittelte Anfrage kann noch eine Antwort liefern. Die Kontingentsperre gilt auch nach einem Neustart, einem Schlüsselwechsel und dem Leeren des Analysespeichers.

Öffne **Prüfwarteschlange** über die Thunderbird-Symbolleiste, die Thundy-Einstellungen oder das Prüfungsfenster. Die Zähler filtern nach Status. Die Zeiträume beziehen sich auf den lokalen Kalendertag der ersten Zurückstellung. Bei einer Kontingentsperre ist der angezeigte Zeitpunkt der früheste mögliche Versuch. Wenn Thunderbird geschlossen ist, wird der nächste Versuch erst nach dem Start geplant.

Unter **Automatische Wiederaufnahme** lassen sich die Vorgangsarten und der Abstand zwischen Versuchen pro Anbieter einstellen. Standardmäßig sind Berichte, Hash-Abfragen und Suchen aktiviert. Einreichungen von URLs und Dateien erfordern standardmäßig eine erneute Bestätigung. Bestehende Regeln zur Freigabe und Quellenbindung gelten weiterhin. Bei einer unklaren Übermittlung zuerst das Ergebnis beim Anbieter prüfen. „Als geprüft abschließen“ beendet den Vorgang ohne erneuten Versand.

Bei vorübergehenden Fehlern wächst der Zeitabstand. Nach drei fehlgeschlagenen automatischen Wiederholungen ist ein manueller Versuch nötig. Bei fehlender Einwilligung oder Berechtigung die Ursache beheben und die Nachricht erneut prüfen. Das Öffnen der ursprünglichen Nachricht unterliegt den regulären Scan-Einstellungen.

Die lokale IndexedDB ThundyCheckQueue speichert Anbietersperren, Prüfaufträge und Versuche getrennt. Zur Zuordnung nutzt Thundy unter anderem die Nachrichtenkennung und einen Prüfwert für die Quelle. Die Datenbank enthält keine Kopien der Anhänge, API-Schlüssel oder Anfragetexte. Erledigte Einträge und ihr Verlauf werden standardmäßig nach 30 Tagen gelöscht. Die Aufbewahrungsfrist ist einstellbar. Offene Vorgänge und aktive Sperren bleiben erhalten.

## Darstellung und Export

Die Fachansicht in Popup und Nachricht zeigt die erlaubten Kontingentangaben, den gemeldeten Reset und den frühesten lokalen Wiederholungszeitpunkt. Eine lokal zurückgestellte Anfrage wird ausdrücklich als solche bezeichnet. Sie erhält weder eine neue Anbieterbeobachtungszeit noch einen erfundenen HTTP-Status oder Antwortzähler. Ein tatsächlich empfangenes HTTP 429 bleibt dagegen eine dokumentierte Anbieterantwort. Die Standardansicht verwendet weiterhin den verständlichen Kontingent-/Unvollständigkeitsstatus.

Der ausdrücklich ausgelöste lokale Quellenexport enthält dieselben erlaubten Kontingentfelder. Unbekannte Headerfelder werden verworfen; Authentifizierungsheader, Schlüssel und Passwörter werden nicht übernommen. Nach einer neuen erfolgreichen Anbieterantwort werden überholte Fehlermeldungen und Warteangaben ersetzt; Fehlerzähler und vorherige Gefahrenbefunde bleiben erhalten. Kontingentmetadaten verändern weder Anbieterurteile noch historische Linkentscheidungen.

## Verifizierte Dokumentation und Grenzen

Dokumentationsabgleich vom 9. November 2026:

- [Offizielle urlscan-Kontingentdokumentation](https://docs.urlscan.io/pages/api-rate-limits)
- [Offizielle API-Empfehlungen](https://docs.urlscan.io/pages/api-best-practices)
- [Offizielle Scan-API](https://docs.urlscan.io/apis/urlscan-openapi/scanning)

Automatisierte und native Prüfungen verwenden synthetische Antworten. Sie bestätigen die lokale Verarbeitung dokumentierter Felder, keine aktuelle Kontingentgröße oder reale Kontoberechtigung. Die [Hybrid-Fachansicht](HYBRID_FACHANSICHT.md) und die [gemeinsamen Bewertungsregeln](ANBIETER_AUSWERTUNG.md) beschreiben die davon unabhängige Berichtsauswertung.
