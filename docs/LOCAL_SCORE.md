---
layout: guide
lang: de
title: Lokale Bewertung / Local score
---

# Lokaler Score und Entscheidungswert

[Deutsch](#deutsch) · [English](#english)

## Deutsch

In der Nachrichtenansicht und im Popup lässt sich **Lokale Bewertung** aufklappen. Jeder Schritt nennt die angewendete Regel und rechnet den bisherigen Zwischenstand plus die neuen Punkte vor. Darunter stehen die ungekürzte Summe und der begrenzte Wert. Der Linkdialog zeigt die gleiche Rechnung in seiner Fachansicht. Thundy addiert die lokalen Punkte und begrenzt das Ergebnis auf 100. Der Score beschreibt das Gewicht der Hinweise im Regelmodell.

| Lokaler Hinweis | Punkte |
| --- | ---: |
| Treffer auf der lokalen Sperrliste für Absenderadresse oder Domain | 100, beendet die Berechnung |
| Fehlgeschlagenes SPF, DKIM oder DMARC aus einem vertrauten `Authentication-Results`-Header. Für SPF zählt auch `softfail`. | +50 je Verfahren |
| Die Domain von `Reply-To` weicht von der Absenderdomain ab | +50 |
| Erster Kontakt und erkanntes Dringlichkeitswort in Betreff oder Nachricht | +50 zusammen |
| Dringlichkeitswort bei bekanntem Kontakt | +20 |
| Erster Kontakt ohne erkanntes Dringlichkeitswort | +10 |
| Registrierbare Absenderdomain ähnelt einer bekannten Marke. Thundy verwendet eine begrenzte Liste bekannter Domains und einen Editierabstand von 1 bis 2. | +60 einmal |
| Bei bekannter Absenderdomain und vorhandenen Links passt keine Linkdomain zum Absender | +40 einmal |
| Mindestens eine Linkdomain ähnelt einem Eintrag der Markenliste | +60 einmal, auch bei mehreren passenden Links |
| Treffer auf der lokalen Zulassungsliste | +0, wird als Hinweis angezeigt |

Die drei Kontakt- und Dringlichkeitsregeln sind Alternativen. Fehlende oder neutrale Authentifizierungsergebnisse ergeben für das jeweilige Verfahren keine Punkte.

<a id="beispiel-lokaler-score"></a>

### Rechenbeispiel

Ein neuer Absender schreibt eine dringende Nachricht mit einem Link zu einer anderen Domain. Der empfangende, als vertrauenswürdig eingetragene Server meldet zusätzlich `spf=softfail`. Die Fachansicht zeigt diese laufende Rechnung.

| Schritt in der Anzeige | Rechnung | Zwischenstand |
| --- | ---: | ---: |
| Start | 0 | 0 |
| SPF-Softfail aus dem vertrauten Header | 0 + 50 | 50 |
| Erster Kontakt und erkannte Dringlichkeit | 50 + 50 | 100 |
| Keine Linkdomain passt zur Absenderdomain | 100 + 40 | 140 |
| Lokale Bewertung auf 100 begrenzen | min(140, 100) | **100** |

Der **Entscheidungsscore** ist ein eigenes Feld. Er kann konkrete Anbieterbefunde zum betroffenen Objekt einbeziehen. Bei diesem Beispiel ohne Anbieterbefund beträgt er ebenfalls 100. Die Firmenrichtlinie entscheidet mit ihrer Schwelle und den Regeln für bösartige und unvollständige Befunde. Für die numerische Anhangschwelle gilt der verfügbare Hybrid-Analysis-Datei-Score. [Firmenrichtlinie](UNTERNEHMENSRICHTLINIE.md)

<a id="authserv-id-einrichten"></a>

### Vertrauenswürdige Authentifizierungsserver einrichten

1. Bitten Sie die Mailadministration um die `authserv-id` des empfangenden Servers. In `Authentication-Results: mx.example.org; spf=softfail ...` ist sie `mx.example.org`.
2. Öffnen Sie die Thundy-Einstellungen und suchen Sie das Feld **Vertrauenswürdige Authentifizierungsserver (kommagetrennt)**. Tragen Sie diese Kennung ein. Bei mehreren eigenen oder ausdrücklich vertrauten Servern geben Sie alle vollständigen Kennungen kommagetrennt ein.
3. Prüfen Sie mit einer Testmail die Anzeige **Authentication-Results** in der Fachansicht. Thundy wertet die erste Headerzeile dieses Namens nur bei passender Kennung aus. Die Mailadministration muss sicherstellen, dass von außen eingeschleuste Ergebnis-Header für ihre Vertrauensdomäne entfernt werden.

### Standards und Kontext

Die Fachansicht zeigt die vom vertrauenswürdigen Server gemeldeten Ergebnisse von SPF, DKIM, DMARC und ARC. **ARC** liefert Kontext zur Weiterleitung und trägt null Punkte bei. [Authentication-Results, RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html) · [SPF, RFC 7208](https://www.rfc-editor.org/rfc/rfc7208.html) · [DKIM, RFC 6376](https://www.rfc-editor.org/rfc/rfc6376.html) · [DMARC, RFC 9989](https://www.rfc-editor.org/rfc/rfc9989.html) · [ARC, RFC 8617](https://www.rfc-editor.org/rfc/rfc8617.html)

**MITRE ATT&CK** ordnet in Version 1.26.4 die vom Anbieter Hybrid Analysis angegebenen Technik-IDs den betroffenen Links oder Dateien zu. Die IDs verlinken die offizielle Technikreferenz und tragen null Punkte bei. Die NIST Phish Scale misst, wie schwer Menschen eine Phishing-Mail in einer Awareness-Übung erkennen. [MITRE ATT&CK](https://attack.mitre.org/techniques/T1566/) · [NIST Phish Scale](https://csrc.nist.gov/pubs/tn/2276/final)

## English

Expand **Local assessment** in the message view or popup to see each applied rule with the previous subtotal, its points and the new subtotal. The raw sum and capped value follow the list. The link dialog shows the same calculation in its expert view. Thundy adds the local points and caps the result at 100. The score expresses the weight of the signals in the rules.

| Local signal | Points |
| --- | ---: |
| Sender address or domain is on the local blocklist | 100 and stop |
| Failed SPF, DKIM or DMARC in a trusted `Authentication-Results` header. SPF `softfail` also counts. | +50 per method |
| `Reply-To` domain differs from the sender domain | +50 |
| First contact and an urgency word in the subject or body | +50 together |
| Urgency word and an existing contact | +20 |
| First contact without a detected urgency word | +10 |
| Registrable sender domain resembles an entry in the known brand list, with an edit distance of 1 to 2 | +60 once |
| The sender domain is known, the message contains links, and none match the sender domain | +40 once |
| At least one link domain resembles an entry in the brand list | +60 once, even when several links match |
| Match on the local allowlist | +0 and a note |

The three contact and urgency rules are alternatives. Missing or neutral authentication results add zero points for that method.

<a id="local-score-example"></a>

### Worked example

A new sender writes an urgent message with a link to another domain. The receiving server configured as trusted also reports `spf=softfail`. The expert view shows these running subtotals.

| Step shown | Calculation | Subtotal |
| --- | ---: | ---: |
| Start | 0 | 0 |
| SPF softfail from the trusted header | 0 + 50 | 50 |
| First contact and detected urgency | 50 + 50 | 100 |
| No link domain matches the sender domain | 100 + 40 | 140 |
| Cap the local assessment at 100 | min(140, 100) | **100** |

The **decision score** appears in a separate field and can include provider findings bound to the affected resource. In this example without a provider finding, it is also 100. Managed policy applies its threshold and its rules for malicious and incomplete findings. The numeric attachment threshold uses the available Hybrid Analysis file score. [Managed Thunderbird policy](enterprise-policy.en.md)

<a id="configure-authserv-id"></a>

### Configure trusted authentication servers

1. Ask the mail administrator for the receiving server's `authserv-id`. In `Authentication-Results: mx.example.org; spf=softfail ...`, the ID is `mx.example.org`.
2. In Thundy settings, find **Trusted authentication servers (comma-separated)**. Enter the ID. For multiple servers you operate or explicitly trust, enter their complete IDs separated by commas.
3. Use a test message to verify **Authentication-Results** in expert view. Thundy uses the first header of that name only if its ID matches. The mail administrator must strip external result headers that claim to belong to the server's trust boundary.

### Standards and context

The expert view shows the trusted server's values for SPF, DKIM, DMARC and ARC. **ARC** provides forwarding context and adds zero points. [Authentication-Results, RFC 8601](https://www.rfc-editor.org/rfc/rfc8601.html) · [SPF, RFC 7208](https://www.rfc-editor.org/rfc/rfc7208.html) · [DKIM, RFC 6376](https://www.rfc-editor.org/rfc/rfc6376.html) · [DMARC, RFC 9989](https://www.rfc-editor.org/rfc/rfc9989.html) · [ARC, RFC 8617](https://www.rfc-editor.org/rfc/rfc8617.html)

In version 1.26.4, **MITRE ATT&CK** associates technique IDs from Hybrid Analysis with their matching link or attachment. The IDs link to the official technique reference and add zero points. The NIST Phish Scale rates how difficult a phishing email is for people to recognize in training. [MITRE ATT&CK](https://attack.mitre.org/techniques/T1566/) · [NIST Phish Scale](https://csrc.nist.gov/pubs/tn/2276/final)
