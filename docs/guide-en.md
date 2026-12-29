---
layout: guide
lang: en
title: Documentation in English
---

# Thundy AV documentation

[Deutsch](guide-de.md) · [Downloads and other languages](index.html)

- [Set up Thundy and check mail](#set-up-and-check-mail)
- [Deploy Thunderbird in an organization](#deploy-thunderbird)
- [Investigate security incidents](#investigate-security-incidents)
- [Support, development and release evidence](#support-and-development)

<a id="set-up-and-check-mail"></a>

## Set up Thundy and check mail

### Install

Thundy AV is a MailExtension for Thunderbird **140** or later. Get the approved XPI and its `SHA256SUMS.txt` from the [download page](index_en.html). Compare the checksum with the downloaded XPI. In a Thunderbird test profile, open Add-ons Manager and choose **Install Add-on From File**. The download page shows the release's signing status.

The setup wizard covers language selection, link protection and optional provider analysis. Local checks work without API keys. Appearance preferences include Light, Dark and Follow Thunderbird, information density, and simple or expert results.

### First test without an API key

1. Leave link protection enabled in the setup wizard and choose **Finish with local checks**.
2. Download the [sample message](thundy-test.eml). Open the EML file in Thunderbird or drag it to a local folder in your test profile and open it there.
3. Click the sample link. The Thundy dialog shows the destination and waits for your decision before handing it to the browser. “No URL scan results are available” describes the state of external analysis. Choose **Cancel**. The link audit records the cancelled attempt.
4. Choose **Save with Thundy** in Thundy's attachment view. If attachment protection is enabled, your protection rule determines what appears. Attachment protection applies to Thundy's own open and save actions.

### Everyday protection

- The overview shows the finding and an expandable [local score with rule contributions](LOCAL_SCORE.md#english). Open **Inspection details** for coverage and provider findings. The resource view can group detections by family, category, brand or signature.
- The link dialog shows severity, URL scan progress and available threat categories, impersonated brands and malware families. **Expert view** expands the provider evidence and the local score contributions. For attachments, use **Open with Thundy** or **Save with Thundy**.
- In administration settings, you can wait for pending scans, allow direct opening below a score and retain the link audit without a fixed entry count. “Opening requested automatically” records that Thunderbird accepted the automatic request. When company reporting is enabled, use the event ID to find the incident.

### Providers and privacy

Configure each provider in Settings. Use the API key instructions next to each provider and pause it without removing its key. Hybrid Analysis and VirusTotal check attachment hashes, URLhaus checks domains, and AbuseIPDB or VirusTotal check public IP reputation. Hybrid Analysis and urlscan.io can also analyze full links.

Starting with **1.26.3**, automatic scans may use hashes, domains and public IPs according to the scan mode, consent and host permission. Attachments and detected sensitive links require individual approval. At the Maximum tier you can opt into automatic submission of other full URLs separately for Hybrid Analysis and urlscan.io. Both options are off by default. Previously accepted jobs can be retrieved by reference. If the source archive fills, scans continue and mark the new source view as available for the current session. See the [data-flow and privacy policy](privacy_policy.md#english) for the transfer matrix and local retention.

<a id="deploy-thunderbird"></a>

## Deploy Thunderbird in an organization

1. [Configure Thunderbird and `policies.json`](enterprise-policy.en.md). IT can set separate link and attachment rules and direct incident reports to an internal HTTPS endpoint.
2. [Install and configure the Python receiver](python-receiver.en.md). The standalone service accepts events into SQLite and sends email through an SMTP relay.
3. [Send a test event and verify email delivery](python-receiver.en.md#testing-and-thunderbird). The event ID connects Thunderbird, receiver status and email. See the [reporting contract](enterprise-policy.en.md#reporting-and-event-fields) for fields and provider references.

## Investigate security incidents

1. In the alert, identify the affected link or attachment. In expert view, check which provider reported the affected resource. Review its verdict, category, brand or malware family and open an available report.
2. Read the [worked example of local score subtotals](LOCAL_SCORE.md#local-score-example) and identify the policy rule behind the decision. [Configure trusted authentication servers](LOCAL_SCORE.md#configure-authserv-id) · [MITRE ATT&CK and ARC](LOCAL_SCORE.md#standards-and-context)
3. [Trace the event ID from the link audit to the mailbox](python-receiver.en.md#trace-an-event). Use the [pilot exercise](python-receiver.en.md#pilot-the-delivery-chain) to check how the system handles allowed, warned and blocked attempts.

## Support and development

- [Support and FAQ](support_faq.md#english) · [Privacy and local data](privacy_policy.md#english)
- [Architecture, build and verification commands](https://github.com/VaZuLeS/Thunderbird-Antivirus#develop-and-verify) · [Development setup in German](quickstart.md)
- [Published status and verification records in German](AKTUELLER_PRODUKTSTAND.md) · [Release history](https://github.com/VaZuLeS/Thunderbird-Antivirus/releases)

The React demo simulates decisions in a browser. The optional Node tools work with local enterprise data. The Python receiver is the standalone HTTPS and SMTP service.
