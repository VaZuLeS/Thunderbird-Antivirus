// Bundled English fallback: no remote translation loading.
const ThundyI18n = (() => {
    const languages = Object.freeze({"bg":"Български","cs":"Čeština","da":"Dansk","de":"Deutsch","el":"Ελληνικά","en":"English","es":"Español","et":"Eesti","fi":"Suomi","fr":"Français","ga":"Gaeilge","hr":"Hrvatski","hu":"Magyar","it":"Italiano","lt":"Lietuvių","lv":"Latviešu","mt":"Malti","nl":"Nederlands","pl":"Polski","pt":"Português","ro":"Română","sk":"Slovenčina","sl":"Slovenščina","sv":"Svenska"});
    const fallback = {
  "authNoTrustedResult": {
    "message": "No result from a trusted source"
  },
  "linkAuditUnlimitedEntries": {
    "message": "Unlimited entries"
  },
  "linkAuditUnlimitedDays": {
    "message": "Unlimited retention period"
  },
  "linkPreviousFinding": {
    "message": "Earlier finding"
  },
  "protectionSeverity_low": {
    "message": "Low risk"
  },
  "protectionSeverity_unknown": {
    "message": "Risk unknown"
  },
  "protectionSeverity_caution": {
    "message": "Caution"
  },
  "protectionSeverity_high": {
    "message": "High risk"
  },
  "protectionSeverity_critical": {
    "message": "Critical risk",
    "description": "Highest risk level. Keep the distinction from High risk."
  },
  "linkScanSummary": {
    "message": "URL scan results"
  },
  "linkScansPending": {
    "message": "URL scans are still running."
  },
  "linkNoScanResults": {
    "message": "No URL scan results are available."
  },
  "protectionCategoryUnavailable": {
    "message": "The provider gave no threat category."
  },
  "linkWaitForResults": {
    "message": "Wait for pending URL scans"
  },
  "linkAutoOpenBelow": {
    "message": "Open directly below this score",
    "description": "Setting for links. A score strictly below the threshold can skip the link dialog."
  },
  "linkOpeningOptionsHelp": {
    "message": "Leave the score empty to always show the link dialog."
  },
  "linkAuditRetentionTitle": {
    "message": "Link audit retention"
  },
  "linkAuditLimit": {
    "message": "Maximum entries"
  },
  "linkAuditDays": {
    "message": "Days to keep"
  },
  "protectionManagedColors": {
    "message": "Severity colors are set by your organization."
  },
  "linkOpenedAutomatically": {
    "message": "Opened automatically"
  },
  "providerSwitchHelp": {
    "message": "Switch providers on or off and save your settings. Saved keys and findings are kept when you pause a provider."
  },
  "providerKeyLink": {
    "message": "Get an API key"
  },
  "providerDocsLink": {
    "message": "API documentation"
  },
  "providerApiKeyLabel": {
    "message": "API key"
  },
  "providerUse": {
    "message": "Use this provider"
  },
  "providerVirusUse": {
    "message": "Use VirusTotal for file checks"
  },
  "providerHybridStrength": {
    "message": "Finds existing reports for known file hashes. With authorized uploads, Falcon Sandbox can analyze what a file does when it runs."
  },
  "providerHybridSetup": {
    "message": "Create an account, then open Profile → API Key to create a key."
  },
  "providerUrlhausStrength": {
    "message": "Checks link hosts against reported sources of malware."
  },
  "providerUrlhausSetup": {
    "message": "Sign in to abuse.ch and get an Auth-Key from your account."
  },
  "providerUrlscanStrength": {
    "message": "Examines full URLs and redirects for signs of phishing. Thundy uses it at the Maximum privacy tier."
  },
  "providerUrlscanSetup": {
    "message": "Create an account and choose Settings & API → New API key."
  },
  "providerVirusTotalStrength": {
    "message": "Looks up a file’s SHA-256 hash and shows findings from multiple scanning engines."
  },
  "providerVirusTotalSetup": {
    "message": "Sign in to VirusTotal and copy the key from your profile’s API Key page."
  },
  "providerIpTitle": {
    "message": "IP reputation"
  },
  "providerIpUse": {
    "message": "Check IP reputation"
  },
  "providerIpChoose": {
    "message": "IP reputation provider"
  },
  "providerIpKeyNotice": {
    "message": "Enter a key from the selected provider. Pausing IP checks keeps your provider selection and key."
  },
  "providerIpGuide": {
    "message": "Choose and set up an IP reputation provider"
  },
  "providerVirusIpStrength": {
    "message": "Checks public IPs against VirusTotal’s detection engines and community ratings."
  },
  "providerAbuseStrength": {
    "message": "Uses community reports to identify public IPs associated with spam, scanning or other abuse."
  },
  "providerAbuseSetup": {
    "message": "Create an AbuseIPDB account and generate or copy a key from the API tab in the dashboard."
  },
  "providerIpVirusKey": {
    "message": "VirusTotal API key for IP reputation"
  },
  "providerIpAbuseKey": {
    "message": "AbuseIPDB API key"
  },
  "providerTestDisabled": {
    "message": "Enable the provider and save before testing the key."
  },
  "analysisReason_provider_disabled": {
    "message": "This provider is paused in settings."
  },
  "extensionName": {
    "message": "Thundy AV – Email Scanner for Thunderbird",
    "description": "Name of the add-on as shown in the add-on manager and on the store listing."
  },
  "extensionDescription": {
    "message": "Optional, opt-in scanner for email attachments and links. Nothing leaves your computer without your explicit consent.",
    "description": "Short description of the add-on (max. 132 characters)."
  },
  "actionTitle": {
    "message": "Thundy AV – scan status for this message",
    "description": "Tooltip of the message display action button."
  },
  "bannerScanOnce": {
    "message": "Scan this message once"
  },
  "bannerScanSender": {
    "message": "Always scan this sender"
  },
  "bannerTitleOptIn": {
    "message": "Thundy AV: real-time scanning is not enabled for this message."
  },
  "bannerNoteOptIn": {
    "message": "Scanning transmits data to external analysis services, but only if you enabled it in the add-on settings and only after you give your consent. See the add-on options."
  },
  "bannerScanRunning": {
    "message": "Scanning…"
  },
  "bannerScanDone": {
    "message": "Requests completed — see analysis sources"
  },
  "bannerScanFailed": {
    "message": "Scan failed"
  },
  "bannerPermissionDenied": {
    "message": "Required host permission was denied"
  },
  "bannerConsentMissing": {
    "message": "New external requests are disabled. Previously stored reports may still be shown."
  },
  "bannerThreatTitle": {
    "message": "Thundy AV warning"
  },
  "bannerThreatScore": {
    "message": "Risk score: $SCORE$ of 100",
    "description": "$SCORE$ is the displayed risk score, from 0 to 100. Higher values mean greater risk.",
    "placeholders": {
      "score": {
        "content": "$1"
      }
    }
  },
  "bannerSenderOptIn": {
    "message": "This sender is now scanned automatically."
  },
  "notificationScanStarted": {
    "message": "Scan started for: $URL$",
    "placeholders": {
      "url": {
        "content": "$1"
      }
    }
  },
  "notificationScanSubmitted": {
    "message": "Scan submitted successfully. Job ID: $JOBID$",
    "placeholders": {
      "jobid": {
        "content": "$1"
      }
    }
  },
  "notificationScanError": {
    "message": "Scan error: $ERROR$",
    "placeholders": {
      "error": {
        "content": "$1"
      }
    }
  },
  "notificationTitle": {
    "message": "Thundy AV Scanner"
  },
  "notificationTitleError": {
    "message": "Thundy AV Scanner error"
  },
  "bannerAuthPass": {
    "message": "Trusted server reports SPF/DKIM/DMARC passed"
  },
  "bannerOpenOptions": {
    "message": "Open options"
  },
  "menuScanLink": {
    "message": "Scan link with Thundy AV"
  },
  "menuScanMessageLinks": {
    "message": "Scan all links of this message"
  },
  "notificationNoLinks": {
    "message": "No links found in this message."
  },
  "bannerPermissionDeniedHint": {
    "message": "The host permission for the analysis service is missing. Please grant it in the add-on options."
  },
  "errorHostPermissionMissing": {
    "message": "Host permission for the analysis service is missing. Please grant it in the add-on options."
  },
  "errorTierUploadBlocked": {
    "message": "Uploading attachments is disabled in the privacy tier \"Strict\". Switch to \"Balanced\" or \"Maximum\" in the add-on options."
  },
  "errorTierUrlScanBlocked": {
    "message": "Submitting URLs is only allowed in the privacy tier \"Maximum\". Change the tier in the add-on options."
  },
  "notificationInjectionFailed": {
    "message": "The banner could not be inserted into the message view. Please report this with your Thunderbird version."
  },
  "bannerTierBlocked": {
    "message": "This action is not allowed by the current privacy tier. See the add-on options."
  },
  "ui_001": {
    "message": "Warning:"
  },
  "ui_002": {
    "message": " No Hybrid Analysis API key configured. You can use local checks or configure a provider in settings."
  },
  "ui_003": {
    "message": "Open settings"
  },
  "ui_004": {
    "message": "Select an email to inspect it."
  },
  "ui_005": {
    "message": "Loading analysis results…"
  },
  "ui_006": {
    "message": "External analysis is disabled: no hashes, files or links are sent to analysis services."
  },
  "ui_007": {
    "message": "No stored attachment or link scan results are available for this message."
  },
  "ui_008": {
    "message": "No analysis results available for this email."
  },
  "ui_009": {
    "message": "Unexpected error while loading analysis results."
  },
  "ui_010": {
    "message": "Status:"
  },
  "ui_011": {
    "message": " Analysis is still in progress. Please try again later."
  },
  "ui_012": {
    "message": "SHA-256: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_013": {
    "message": "Threat score:"
  },
  "ui_014": {
    "message": "Verdict:"
  },
  "ui_015": {
    "message": "Malware family:"
  },
  "ui_016": {
    "message": "Multiscan result: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_017": {
    "message": "Additional information:"
  },
  "ui_018": {
    "message": "Analysis started: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_019": {
    "message": "Tags: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_020": {
    "message": "VirusTotal results:"
  },
  "ui_021": {
    "message": "Malicious: $P1$$P2$",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_022": {
    "message": "Undetected: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_023": {
    "message": "Suspicious: $P1$$P2$",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_024": {
    "message": "Harmless: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_025": {
    "message": "Scanner: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_026": {
    "message": "Status: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_027": {
    "message": "Antivirus results:"
  },
  "ui_028": {
    "message": "AV: $P1$ – verdict: $P2$",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_029": {
    "message": "No scanner results available."
  },
  "ui_030": {
    "message": "SHA-256 hash: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_031": {
    "message": "Last file name: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_032": {
    "message": "Size: $P1$ bytes",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_033": {
    "message": "Type: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_034": {
    "message": "Scan again"
  },
  "ui_035": {
    "message": "Sanitize and download (local)"
  },
  "ui_036": {
    "message": "Checked item: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_037": {
    "message": "Local result: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_038": {
    "message": "SHA-256: $P1$ – external analysis is disabled.",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_039": {
    "message": "No external lookup because external analysis is disabled."
  },
  "ui_040": {
    "message": "external-analysis-disabled"
  },
  "ui_041": {
    "message": "Submitting scan…"
  },
  "ui_042": {
    "message": "Uploading file for a new scan…"
  },
  "ui_043": {
    "message": "Scan submitted. Reloading results…"
  },
  "ui_044": {
    "message": "Successful"
  },
  "ui_045": {
    "message": "Scan failed: "
  },
  "ui_046": {
    "message": "Unknown error"
  },
  "ui_047": {
    "message": "Try again"
  },
  "ui_048": {
    "message": "Communication error: "
  },
  "ui_049": {
    "message": "Sanitizing…"
  },
  "ui_050": {
    "message": "Sanitizing HTML locally…"
  },
  "ui_051": {
    "message": "Download started."
  },
  "ui_052": {
    "message": "Sanitized"
  },
  "ui_053": {
    "message": "Download failed: "
  },
  "ui_054": {
    "message": "API error: $P1$ for item $P2$",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_055": {
    "message": " (The API key may be invalid or missing.)"
  },
  "ui_056": {
    "message": "Network error: $P1$ for item $P2$",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_057": {
    "message": "Submitting URL…"
  },
  "ui_058": {
    "message": "Sending URL to Hybrid Analysis…"
  },
  "ui_059": {
    "message": "Scan submitted. Loading results…"
  },
  "ui_060": {
    "message": "Upload failed: "
  },
  "ui_061": {
    "message": "URL: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_062": {
    "message": "This URL was found in the email. To protect your privacy, it was "
  },
  "ui_063": {
    "message": "not uploaded automatically"
  },
  "ui_064": {
    "message": "Scan URL now"
  },
  "ui_065": {
    "message": "Uploading…"
  },
  "ui_066": {
    "message": "Sending file to Hybrid Analysis…"
  },
  "ui_067": {
    "message": "Upload completed. Loading results…"
  },
  "ui_068": {
    "message": "Scan file now (upload)"
  },
  "ui_069": {
    "message": "Attachment: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_070": {
    "message": "No external report is available for this file. To protect your privacy, it was "
  },
  "ui_071": {
    "message": "Automatic uploads are disabled; the privacy tier still applies to manual scans."
  },
  "ui_072": {
    "message": "Link protection remains available alongside automatic scanning."
  },
  "ui_073": {
    "message": "Saving…"
  },
  "ui_074": {
    "message": "Settings saved."
  },
  "ui_075": {
    "message": "Save"
  },
  "ui_076": {
    "message": "Permission to transmit data was not granted. Nothing will be sent."
  },
  "ui_077": {
    "message": "Host permission was not granted for: "
  },
  "ui_078": {
    "message": ". Checks for these providers are unavailable without permission."
  },
  "ui_079": {
    "message": "Could not save settings."
  },
  "ui_080": {
    "message": "Clear the cache? This removes all locally stored analysis results."
  },
  "ui_081": {
    "message": "Clearing…"
  },
  "ui_082": {
    "message": "Cache cleared."
  },
  "ui_083": {
    "message": "No database exists yet, or it is already empty."
  },
  "ui_084": {
    "message": "Could not clear the cache."
  },
  "ui_085": {
    "message": "Clear cache"
  },
  "ui_086": {
    "message": "API key missing."
  },
  "ui_087": {
    "message": "SPF check failed (possible spoofing)."
  },
  "ui_088": {
    "message": "DKIM signature is invalid (possible spoofing)."
  },
  "ui_089": {
    "message": "DMARC check failed (possible spoofing)."
  },
  "ui_090": {
    "message": "URLhaus lists domain ($P1$) as malicious.",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_091": {
    "message": "Reply-To domain ($P1$) differs from sender domain ($P2$).",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_092": {
    "message": "Possible business email compromise: first contact with this sender and urgency keywords found ($P1$).",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_093": {
    "message": "Urgency keywords found ($P1$). Check this request carefully.",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_094": {
    "message": "This is your first communication with this sender."
  },
  "ui_095": {
    "message": "Sender domain ($P1$) resembles the known brand $P2$.",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_096": {
    "message": "Link domain ($P1$) resembles the known brand $P2$.",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      }
    }
  },
  "ui_097": {
    "message": "None of the links in the text point to the sender domain ($P1$).",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_098": {
    "message": "CLEAN"
  },
  "ui_099": {
    "message": "URL scan failed: "
  },
  "ui_100": {
    "message": "Could not start urlscan.io scan: "
  },
  "ui_101": {
    "message": "urlscan.io did not return a scan ID."
  },
  "ui_102": {
    "message": "urlscan.io identified the URL as malicious."
  },
  "ui_103": {
    "message": "Visual detection: the page impersonates "
  },
  "ui_104": {
    "message": " (suspected phishing)."
  },
  "ui_105": {
    "message": "Could not retrieve urlscan.io results: "
  },
  "ui_106": {
    "message": "Thundy AV – Email Scanner"
  },
  "ui_107": {
    "message": "View all Hybrid Analysis submissions"
  },
  "ui_108": {
    "message": "View all Hybrid Analysis submissions (opens a new tab)"
  },
  "ui_109": {
    "message": "Subject:"
  },
  "ui_110": {
    "message": "From:"
  },
  "ui_111": {
    "message": "Message ID:"
  },
  "ui_112": {
    "message": "Thundy AV settings"
  },
  "ui_113": {
    "message": "Hybrid Analysis is a malware analysis service. You can submit files for static and dynamic analysis."
  },
  "ui_114": {
    "message": "Hybrid Analysis uses CrowdStrike Falcon Sandbox to investigate unknown threats."
  },
  "ui_115": {
    "message": "Provider accounts and service terms apply to external analysis. Local checks do not require an account."
  },
  "ui_116": {
    "message": "Thundy AV settings"
  },
  "ui_117": {
    "message": "What is Hybrid Analysis?"
  },
  "ui_118": {
    "message": "For external file analysis, obtain an API key from"
  },
  "ui_119": {
    "message": "After signing in, go to your profile and find the API KEY section."
  },
  "ui_120": {
    "message": "Paste the API key here. Local checks work without it."
  },
  "ui_121": {
    "message": "API key setup"
  },
  "ui_122": {
    "message": "hybrid-analysis.com"
  },
  "ui_123": {
    "message": "hybrid-analysis.com (opens a new tab)"
  },
  "ui_124": {
    "message": "Allow external analysis (send data to third-party providers)"
  },
  "ui_125": {
    "message": "Without this consent,"
  },
  "ui_126": {
    "message": " hashes, files, links or IP addresses are sent to external services. After consent, authorized scans may send attachment and link data to Hybrid Analysis, VirusTotal, urlscan.io, URLhaus or AbuseIPDB, depending on the privacy tier. Turn this option off to withdraw consent. Details:"
  },
  "ui_127": {
    "message": "no"
  },
  "ui_128": {
    "message": "Privacy policy"
  },
  "ui_129": {
    "message": "Privacy policy (opens a new tab)"
  },
  "ui_130": {
    "message": "Hybrid Analysis API key (optional):"
  },
  "ui_131": {
    "message": "e.g. abcdef123456…"
  },
  "ui_132": {
    "message": "URLhaus API key (optional domain reputation):"
  },
  "ui_133": {
    "message": "You can obtain an API key at"
  },
  "ui_134": {
    "message": "."
  },
  "ui_135": {
    "message": "urlhaus.abuse.ch"
  },
  "ui_136": {
    "message": "urlhaus.abuse.ch (opens a new tab)"
  },
  "ui_137": {
    "message": "urlscan.io API key (optional URL analysis):"
  },
  "ui_138": {
    "message": "You can obtain an API key at"
  },
  "ui_139": {
    "message": "urlscan.io"
  },
  "ui_140": {
    "message": "urlscan.io (opens a new tab)"
  },
  "ui_141": {
    "message": "VirusTotal API key (optional file reputation):"
  },
  "ui_142": {
    "message": "virustotal.com"
  },
  "ui_143": {
    "message": "virustotal.com (opens a new tab)"
  },
  "ui_144": {
    "message": "Privacy tier:"
  },
  "ui_145": {
    "message": "Strict (default: hashes and domains only, no uploads)"
  },
  "ui_146": {
    "message": "Balanced (upload unknown files, no complete URLs)"
  },
  "ui_147": {
    "message": "Maximum analysis (upload unknown files and complete URLs)"
  },
  "ui_148": {
    "message": "Limits the data sent to analysis providers. Applies only when external analysis is enabled."
  },
  "ui_149": {
    "message": "IP reputation (check Received headers):"
  },
  "ui_150": {
    "message": "Disabled"
  },
  "ui_151": {
    "message": "VirusTotal (requires a VirusTotal API key)"
  },
  "ui_152": {
    "message": "AbuseIPDB (requires an AbuseIPDB API key)"
  },
  "ui_153": {
    "message": "IP reputation API key:"
  },
  "ui_154": {
    "message": "Sends public IP addresses from the email's Received headers to the selected provider. Requires external analysis consent and a scan authorization."
  },
  "ui_155": {
    "message": "Allowlist (comma-separated domains or email addresses):"
  },
  "ui_156": {
    "message": "e.g. example.com, test@example.com"
  },
  "ui_157": {
    "message": "Trusted sender entries suppress local sender warnings. They do not authorize external scans."
  },
  "ui_158": {
    "message": "Blocklist (comma-separated domains or email addresses):"
  },
  "ui_159": {
    "message": "Enter blocked domains or email addresses."
  },
  "ui_160": {
    "message": "Always scan manually (no automatic uploads)"
  },
  "ui_161": {
    "message": "Prevents automatic external scans. Explicit manual actions still require consent and the appropriate privacy tier."
  },
  "ui_162": {
    "message": "Refresh pending link reports automatically"
  },
  "ui_163": {
    "message": "Link checks require consent, a scan authorization and the appropriate privacy tier."
  },
  "ui_164": {
    "message": "Check links before opening them"
  },
  "ui_165": {
    "message": "Pauses navigation to show the result. Unchecked links and errors are clearly identified. Full URL analysis requires the Maximum tier. Full links and attachments require individual confirmation."
  },
  "ui_166": {
    "message": "Remember to save your settings."
  },
  "ui_167": {
    "message": "Data management"
  },
  "ui_168": {
    "message": "Clear locally stored results and reputation caches."
  },
  "linkChecking": {
    "message": "Checking link…"
  },
  "linkWarning": {
    "message": "This link was reported as suspicious or malicious."
  },
  "linkUnknown": {
    "message": "This link could not be checked. Opening it may be risky."
  },
  "linkNoDetection": {
    "message": "No threat detected by the provider. This is not a guarantee of safety."
  },
  "linkProceed": {
    "message": "Open link anyway"
  },
  "linkCancel": {
    "message": "Cancel"
  },
  "localMode": {
    "message": "Local checks work without API keys. External scans require your consent and a message or sender authorization."
  },
  "statusNormal": {
    "message": " (No detection)"
  },
  "statusSuspicious": {
    "message": " (Suspicious)"
  },
  "statusCritical": {
    "message": " (Critical)"
  },
  "noSubject": {
    "message": "(No subject)"
  },
  "noSender": {
    "message": "(Unknown sender)"
  },
  "noId": {
    "message": "(No ID)"
  },
  "unknownAttachment": {
    "message": "Unknown"
  },
  "statusDangerous": {
    "message": " (Dangerous)"
  },
  "sizeLimit": {
    "message": "Attachment exceeds the 25 MiB local size limit and was not read or uploaded."
  },
  "trustedAuthLabel": {
    "message": "Trusted authentication servers (comma-separated)"
  },
  "trustedAuthHelp": {
    "message": "Only list recipient mail servers you administer or explicitly trust. Unconfigured header reports remain unverified."
  },
  "consentHelp": {
    "message": "Without consent, nothing is sent externally. After consent, only explicitly authorized messages or senders are scanned. Hashes, domains and public IPs may be sent in Strict; Balanced also permits unknown file uploads; Maximum also permits complete URL uploads. Turn this option off to stop new transfers and cancel pending requests. Previously transmitted data cannot be recalled. Full links and attachments require individual confirmation."
  },
  "visualImpersonation": {
    "message": "Visual detection: the page impersonates $BRANDS$ (suspected phishing).",
    "placeholders": {
      "brands": {
        "content": "$1"
      }
    }
  },
  "reasonBlockedEmail": {
    "message": "Sender email ($P1$) is on the blocklist.",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "reasonBlockedDomain": {
    "message": "Sender domain ($P1$) is on the blocklist ($P2$).",
    "placeholders": {
      "p2": {
        "content": "$2"
      },
      "p1": {
        "content": "$1"
      }
    }
  },
  "reasonAllowedEmail": {
    "message": "Sender email ($P1$) is on the allowlist.",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "reasonAllowedDomain": {
    "message": "Sender domain ($P1$) is on the allowlist ($P2$).",
    "placeholders": {
      "p2": {
        "content": "$2"
      },
      "p1": {
        "content": "$1"
      }
    }
  },
  "urlscanVisibility": {
    "message": "urlscan.io submissions are unlisted, not private. A complete URL can contain personal data or access tokens. Submit only URLs you are allowed to share."
  },
  "notificationScanCount": {
    "message": "Submitted scans: $COUNT$",
    "placeholders": {
      "count": {
        "content": "$1"
      }
    }
  },
  "gatewayRequestTimeout": {
    "message": "The provider request was cancelled or timed out."
  },
  "gatewayInvalidJson": {
    "message": "The provider returned an unreadable response."
  },
  "gatewayNetworkError": {
    "message": "The provider could not be reached."
  },
  "noMessageFound": {
    "message": "No displayed message found."
  },
  "providerNoDetection": {
    "message": "No threat detected"
  },
  "providerMalicious": {
    "message": "Malicious"
  },
  "providerSuspicious": {
    "message": "Suspicious"
  },
  "providerPending": {
    "message": "Analysis pending"
  },
  "privacyLocalData": {
    "message": "Thundy AV reads the displayed message, its sender, subject, headers, text and attachments to perform local checks. Local checks work without API keys. There is no telemetry and no developer analysis server."
  },
  "privacyProviders": {
    "message": "Authorized external requests go directly to configured providers: Hybrid Analysis for file hashes and uploads, VirusTotal for file hashes or IP reputation, URLhaus for domains, urlscan.io for complete URLs and AbuseIPDB for public IPs. Hashes can identify known files. Provider terms and privacy policies apply; submitted data may be shared by the provider."
  },
  "privacyRetention": {
    "message": "Settings, consent, sender authorizations and API keys are stored in your Thunderbird profile. API keys are not encrypted there. Local scan records can include subjects, sender addresses, complete links and attachment metadata. The cache retains up to 1,000 message records for 30 days and is cleaned on database startup. In-memory reputation results expire after 15 minutes."
  },
  "privacyControl": {
    "message": "Turn off external analysis to stop new requests and cancel pending requests. Already transmitted data cannot be recalled. Use Clear cache to delete stored analysis results and reputation caches. Individual sender authorizations can be removed in settings."
  },
  "privacyDetailed": {
    "message": "Detailed privacy policy (English/German)"
  },
  "senderAuthorizationsLabel": {
    "message": "Authorized senders (one email address per line)"
  },
  "senderAuthorizationsHelp": {
    "message": "These senders may be scanned automatically when external analysis is enabled. Remove an address to stop automatic scans for future messages. This list does not bypass the privacy tier or manual mode."
  },
  "invalidSenderAddress": {
    "message": "Enter plain email addresses, one per line."
  },
  "popupSubtitle": {
    "message": "Message security overview"
  },
  "popupDetails": {
    "message": "Technical message details"
  },
  "popupLocalAssessment": {
    "message": "Local risk assessment"
  },
  "popupLocalExplanation": {
    "message": "Local indicators only. This score is not an antivirus verdict or a guarantee of safety."
  },
  "linkDialogTitle": {
    "message": "Check before opening"
  },
  "linkDestination": {
    "message": "Destination website"
  },
  "linkUrlDetails": {
    "message": "Show full link address"
  },
  "linkOpenBrowser": {
    "message": "Open in browser"
  },
  "linkOpening": {
    "message": "Opening…"
  },
  "linkOpenFailed": {
    "message": "The link could not be opened. Try again or check your default browser settings."
  },
  "linkCheckLimited": {
    "message": "Only available scan results can be shown. Missing checks do not mean a link is safe."
  },
  "auditTitle": {
    "message": "Link decision log"
  },
  "auditOpen": {
    "message": "Review link log"
  },
  "auditScope": {
    "message": "Logs HTTP(S) clicks intercepted by link protection. OPENED means Thunderbird accepted the opening request without reporting an error. This does not confirm that the operating system started a browser or that the website was visited. Native context-menu opens are not recorded."
  },
  "auditPrivacy": {
    "message": "Stored locally for up to 30 days, 2,000 records or 2 MiB (oldest entries are removed). Full URLs may contain personal data or access tokens. Nothing is uploaded automatically. The local log can be changed or deleted by profile users; it is not a tamper-proof central audit trail. The local score uses the clicked link and message context, not a provider score. Assessment reasons may include sender or domain details."
  },
  "auditSearch": {
    "message": "URL, domain or event ID"
  },
  "auditOutcome": {
    "message": "Decision"
  },
  "auditAll": {
    "message": "All"
  },
  "auditOpened": {
    "message": "Opening requested"
  },
  "auditAborted": {
    "message": "Aborted"
  },
  "auditOpenError": {
    "message": "Opening failed"
  },
  "auditPending": {
    "message": "No completed decision"
  },
  "auditMinScore": {
    "message": "Minimum decision score"
  },
  "auditFrom": {
    "message": "From"
  },
  "auditTo": {
    "message": "To"
  },
  "auditRefresh": {
    "message": "Refresh"
  },
  "auditJson": {
    "message": "Export JSON"
  },
  "auditCsv": {
    "message": "Export CSV"
  },
  "auditClear": {
    "message": "Delete local log"
  },
  "auditExportHelp": {
    "message": "Exports include all filtered rows, not just the current page. JSON includes a SHA-256 checksum for verification; it does not prove authenticity. CSV neutralizes spreadsheet formulas. Exports contain complete URLs: share only with authorized reviewers."
  },
  "auditTime": {
    "message": "Click / decision time"
  },
  "auditLocalScore": {
    "message": "Local score (link and message)"
  },
  "auditVerdict": {
    "message": "Provider result"
  },
  "auditAddress": {
    "message": "URL and details"
  },
  "auditPrevious": {
    "message": "Previous"
  },
  "auditNext": {
    "message": "Next"
  },
  "auditClearConfirm": {
    "message": "Delete all local link log entries? Export required evidence first. Scan results and settings are kept."
  },
  "auditFailure": {
    "message": "The local link log could not be read or saved."
  },
  "auditUnavailable": {
    "message": "Not available"
  },
  "auditScoreAtDecision": {
    "message": "Score at decision"
  },
  "auditRecords": {
    "message": "Records"
  },
  "auditDetails": {
    "message": "Show URL and evidence"
  },
  "auditEventId": {
    "message": "Event ID"
  },
  "auditCancelReason": {
    "message": "Cancellation reason"
  },
  "auditFinalResult": {
    "message": "Latest check result"
  },
  "auditProfile": {
    "message": "Local profile ID"
  },
  "auditExported": {
    "message": "Export saved."
  },
  "auditRiskyOpened": {
    "message": "Opening requested at high risk"
  },
  "auditExportFailed": {
    "message": "Export failed or was cancelled."
  },
  "profilesTitle": {
    "message": "Optional enterprise profiles"
  },
  "profilesIntro": {
    "message": "Choose common systems independently or leave integrations disabled. These profiles prepare configuration; they do not connect to a company service or activate central logging."
  },
  "profilesOpen": {
    "message": "Choose enterprise profiles"
  },
  "profilesBundle": {
    "message": "Suggested combination"
  },
  "profilesLocal": {
    "message": "Local preparation"
  },
  "profilesCustom": {
    "message": "Custom selection"
  },
  "profilesHosting": {
    "message": "Hosting"
  },
  "profilesSso": {
    "message": "Single sign-on (SSO)"
  },
  "profilesDevices": {
    "message": "Device management"
  },
  "profilesSiem": {
    "message": "Security monitoring (SIEM)"
  },
  "profilesTickets": {
    "message": "Ticket system"
  },
  "profilesRequirements": {
    "message": "Required configuration"
  },
  "profilesRequirementsHelp": {
    "message": "Endpoint and account settings are supplied during later setup. The names below identify required settings and secret references; enter no credentials here."
  },
  "profilesPreview": {
    "message": "Configuration draft"
  },
  "profilesPrivacy": {
    "message": "Connections remain disabled. The draft contains no API keys, tokens, clicked URLs or message data. Central data is planned with domain-only redaction."
  },
  "profilesSave": {
    "message": "Save selection locally"
  },
  "profilesExport": {
    "message": "Export configuration draft"
  },
  "profilesReset": {
    "message": "Reset selection"
  },
  "profilesNone": {
    "message": "Disabled / not selected"
  },
  "profilesSelfHosted": {
    "message": "Self-hosted / on-premises"
  },
  "profilesNoExternalSettings": {
    "message": "No external integration settings required for this selection."
  },
  "profilesSaved": {
    "message": "Selection saved locally. Connections remain disabled."
  },
  "profilesExported": {
    "message": "Configuration draft exported. Nothing was activated."
  },
  "profilesFailed": {
    "message": "The selection could not be loaded, saved or exported, or the operation was cancelled."
  },
  "wizardTitle": {
    "message": "Set up Thundy AV"
  },
  "wizardLanguage": {
    "message": "Wizard language"
  },
  "wizardLanguageNote": {
    "message": "This selection applies only to the wizard. The add-on language can be changed in Settings."
  },
  "wizardWelcome": {
    "message": "Welcome"
  },
  "wizardProtection": {
    "message": "Link protection"
  },
  "wizardExternal": {
    "message": "Optional analysis"
  },
  "wizardIntro": {
    "message": "Start with local checks. To inspect an email, use its Thundy AV banner or scan action. You can decide later whether to configure analysis providers."
  },
  "wizardLocalNotice": {
    "message": "Without consent to external analysis, no data is sent to analysis providers. This wizard never grants that consent."
  },
  "wizardPrivacy": {
    "message": "Privacy information"
  },
  "wizardLinkChoice": {
    "message": "Warn before opening links and record decisions locally"
  },
  "wizardLinkExplanation": {
    "message": "The link dialog shows the destination and available risk assessment. Opening hands the link to your browser; it does not prove a website visit."
  },
  "wizardAuditNotice": {
    "message": "The local link log can include full URLs and assessment reasons. It keeps up to 30 days, 2,000 entries or 2 MiB. Profile users can read, change or delete it; it is not a protected corporate audit."
  },
  "wizardExternalExplanation": {
    "message": "External providers are optional and may require API keys. Depending on your privacy tier, hashes, domains, public IPs, files or full URLs can be transmitted. Configure providers and grant consent in settings."
  },
  "wizardNextAction": {
    "message": "What would you like to do next?"
  },
  "wizardKeepLocal": {
    "message": "Finish with local checks"
  },
  "wizardKeepExisting": {
    "message": "Keep existing external settings"
  },
  "wizardExistingExternal": {
    "message": "External analysis is already enabled in this profile. The wizard does not change that consent. Use settings to disable it or review permissions."
  },
  "wizardConfigure": {
    "message": "Configure external analysis in settings"
  },
  "wizardNoConsent": {
    "message": "Choosing this option only opens settings. Nothing is uploaded and no permission is requested by this wizard."
  },
  "wizardBack": {
    "message": "Back"
  },
  "wizardNext": {
    "message": "Next"
  },
  "wizardFinish": {
    "message": "Save setup"
  },
  "wizardFinishConfigure": {
    "message": "Save and open settings"
  },
  "wizardSkip": {
    "message": "Not now"
  },
  "wizardDone": {
    "message": "Setup saved"
  },
  "wizardDoneText": {
    "message": "Your link-protection choice was saved locally. No API key, external consent or sender approval was changed. You can reopen the wizard from settings."
  },
  "wizardSettings": {
    "message": "Open settings"
  },
  "wizardProfilesNotice": {
    "message": "Enterprise profiles are optional configuration drafts. Selecting them does not activate a corporate connection."
  },
  "wizardDeferred": {
    "message": "Setup postponed"
  },
  "wizardDeferredText": {
    "message": "No settings were changed. Reopen the wizard from settings when you are ready."
  },
  "wizardSettingsOpened": {
    "message": "Settings opened. Configure providers and save your consent there."
  },
  "wizardSettingsFailed": {
    "message": "Settings could not be opened. Your setup is saved; use Open settings to retry."
  },
  "wizardSaveFailed": {
    "message": "Setup could not be saved. Your choices remain here; please retry."
  },
  "wizardLoadFailed": {
    "message": "Settings could not be loaded. Nothing was saved. Reload this page to retry."
  },
  "wizardLanguageFailed": {
    "message": "The language could not be loaded. The previous language remains selected."
  },
  "wizardReopen": {
    "message": "Open setup wizard"
  },
  "settingsAppearance": {
    "message": "Appearance"
  },
  "settingsPrivacy": {
    "message": "Privacy"
  },
  "settingsScanning": {
    "message": "Protection"
  },
  "settingsProviders": {
    "message": "Analysis providers"
  },
  "settingsSenders": {
    "message": "Sender rules"
  },
  "settingsData": {
    "message": "Data & tools"
  },
  "settingsWorkspace": {
    "message": "YOUR WORKSPACE"
  },
  "settingsEyebrow": {
    "message": "MAKE IT YOURS"
  },
  "settingsSubtitle": {
    "message": "A calmer space for your email security. Choose your look and fine-tune how you stay protected."
  },
  "settingsLocalBadge": {
    "message": "Local by default"
  },
  "settingsLocalNote": {
    "message": "Your preferences. Stored on this device."
  },
  "settingsSkip": {
    "message": "Skip to settings"
  },
  "settingsProviderGuide": {
    "message": "About providers and API keys"
  },
  "settingsWizardHelp": {
    "message": "Revisit the guided setup at any time."
  },
  "themeIntro": {
    "message": "Make Thundy AV feel like yours. Appearance changes are saved immediately across the add-on."
  },
  "themeMode": {
    "message": "Appearance"
  },
  "themeSystem": {
    "message": "Follow Thunderbird"
  },
  "themeLight": {
    "message": "Light"
  },
  "themeDark": {
    "message": "Dark"
  },
  "themeAccent": {
    "message": "Accent color"
  },
  "themeOcean": {
    "message": "Ocean"
  },
  "themeViolet": {
    "message": "Violet"
  },
  "themeForest": {
    "message": "Forest"
  },
  "themeAmber": {
    "message": "Amber"
  },
  "themeReady": {
    "message": "Appearance saves automatically. Other settings use the Save button."
  },
  "themeSaving": {
    "message": "Saving appearance…"
  },
  "themeSaved": {
    "message": "Appearance saved."
  },
  "themeLoadError": {
    "message": "Appearance could not be loaded. Try reopening settings."
  },
  "themeSaveError": {
    "message": "Appearance could not be saved. Select your choice again to retry."
  },
  "themeRetry": {
    "message": "Retry saving appearance"
  },
  "themeDensity": {
    "message": "Information density"
  },
  "themeComfortable": {
    "message": "Comfortable"
  },
  "themeCompact": {
    "message": "Compact"
  },
  "themeDensityHelp": {
    "message": "Adjust spacing in settings and local admin tools."
  },
  "profilesChanges": {
    "message": "Changes compared with saved selection"
  },
  "profilesDiscard": {
    "message": "Discard unsaved changes"
  },
  "profilesLoadRetry": {
    "message": "Reload saved selection"
  },
  "profilesNotLoaded": {
    "message": "Saved selection not loaded"
  },
  "profilesUnsaved": {
    "message": "Unsaved changes · inactive draft"
  },
  "profilesUnchanged": {
    "message": "Saved selection · inactive draft"
  },
  "profilesSaving": {
    "message": "Saving local selection…"
  },
  "settingsUnsaved": {
    "message": "Unsaved changes"
  },
  "providerUnknown": {
    "message": "Result unknown"
  },
  "auditVerdictAtDecision": {
    "message": "Result at decision"
  },
  "ui_169": {
    "message": "Analysis protocol: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_170": {
    "message": "Job ID: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_171": {
    "message": "Submission ID: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_172": {
    "message": "Protocol retrieved: $P1$",
    "placeholders": {
      "p1": {
        "content": "$1"
      }
    }
  },
  "ui_173": {
    "message": " The analysis is still running (IN_PROGRESS). The result is automatically rechecked every $P1$ seconds (attempt $P2$); the finished analysis protocol appears here without a new request once it is stored.",
    "placeholders": {
      "p1": {
        "content": "$1"
      },
      "p2": {
        "content": "$2"
      },
      "p3": {
        "content": "$3"
      }
    }
  },
  "auditPendingExplanation": {
    "message": "No completed decision is recorded. After a restart or process loss, this remains pending; do not infer that the link was opened or cancelled."
  },
  "auditCancelUser": {
    "message": "Cancelled by the user"
  },
  "auditCancelEscape": {
    "message": "Closed with Escape"
  },
  "auditCancelDestination": {
    "message": "Destination changed"
  },
  "auditCancelContext": {
    "message": "Message context closed"
  },
  "auditCancelUnknown": {
    "message": "Unknown cancellation reason"
  },
  "reportNotSaved": {
    "message": "The report is visible, but could not be saved locally. Reopen it to retry."
  },
  "checkOrigin_live": {
    "message": "Current provider result"
  },
  "checkOrigin_stored": {
    "message": "Stored result"
  },
  "checkOrigin_none": {
    "message": "No provider observation"
  },
  "checkOutcome_success": {
    "message": "Request succeeded"
  },
  "checkOutcome_failed": {
    "message": "Request failed"
  },
  "checkOutcome_disabled": {
    "message": "External analysis disabled"
  },
  "checkOutcome_permission_denied": {
    "message": "Host permission missing"
  },
  "checkOutcome_missing_key": {
    "message": "Provider key missing"
  },
  "checkOutcome_missing_reference": {
    "message": "No provider reference"
  },
  "checkOutcome_not_requested": {
    "message": "No new request"
  },
  "checkOutcome_no_result": {
    "message": "No usable new result"
  },
  "checkAttempted": {
    "message": "Check attempted"
  },
  "checkObserved": {
    "message": "Result observed"
  },
  "auditReasonsAtDecision": {
    "message": "Reasons at decision"
  },
  "auditReasonsLatest": {
    "message": "Latest available reasons"
  },
  "auditReasonsMissing": {
    "message": "Not recorded at the time"
  },
  "coverageSummary": {
    "message": "Coverage — detected: $1; eligible: $2; processed: $3; failed: $4; skipped: $5. Skipped items are unassessed.",
    "description": "The five placeholders are item counts in this order: detected, eligible, processed, failed, skipped. Skipped items received no assessment."
  },
  "supportTitle": {
    "message": "Local support report"
  },
  "supportHelp": {
    "message": "Preview a minimal diagnostic report, then save it locally. Nothing is sent. Checksums do not authenticate its source."
  },
  "supportPreview": {
    "message": "Preview report"
  },
  "supportConfiguration": {
    "message": "Include coarse settings (no keys or sender lists)"
  },
  "supportSave": {
    "message": "Save report locally"
  },
  "coverageAttachments": {
    "message": "Attachments"
  },
  "coverageDomains": {
    "message": "Unique domains"
  },
  "coverageBatch": {
    "message": "Batch links"
  },
  "coverageLimits": {
    "message": "Limits per pass: 100 attachments, 25 MiB per attachment, 100 unique domains, 20 batch links. Processed does not mean externally scanned or safe."
  },
  "localProfileTitle": {
    "message": "Local profiles"
  },
  "localProfileHelp": {
    "message": "Export saved appearance or local protection settings separately. Preview and confirm imports. Keys, consent, permissions, trusted senders and audit history are excluded."
  },
  "localProfileExport": {
    "message": "Export appearance"
  },
  "localProfileFile": {
    "message": "Choose a profile file (JSON, up to 8 KiB)"
  },
  "localProfileInput": {
    "message": "Profile JSON (or paste here)"
  },
  "localProfilePreview": {
    "message": "Preview changes"
  },
  "localProfileApply": {
    "message": "Apply displayed changes"
  },
  "localProfileDiscard": {
    "message": "Discard import"
  },
  "localProfileInvalid": {
    "message": "Invalid profile, unsupported version or forbidden fields. Nothing was applied."
  },
  "localProfileChanged": {
    "message": "Appearance changed since preview. Preview again before applying."
  },
  "localProfileFailed": {
    "message": "Profile could not be saved. Review the current settings and retry."
  },
  "localProfileApplied": {
    "message": "Appearance profile applied. Protection and consent unchanged."
  },
  "analysisTitle": {
    "message": "Analysis sources"
  },
  "analysisMixed": {
    "message": "Local + external checks"
  },
  "analysisExternal": {
    "message": "External observations available"
  },
  "analysisLocal": {
    "message": "Local · no external results recorded"
  },
  "analysisLocalChecked": {
    "message": "Local message/link heuristics completed."
  },
  "analysisLocalPending": {
    "message": "Local assessment not yet recorded."
  },
  "analysisUnknown": {
    "message": "Unknown"
  },
  "analysisTimeUnknown": {
    "message": "Time not recorded"
  },
  "analysisObserved": {
    "message": "Last usable response"
  },
  "analysisFindingObserved": {
    "message": "Finding recorded"
  },
  "analysisAttempted": {
    "message": "Last request attempt"
  },
  "analysisPartial": {
    "message": "Some requests failed; available findings do not cover every item."
  },
  "analysisOtherServices": {
    "message": "Other services / not checked"
  },
  "analysisLimit": {
    "message": "A local score is not an antivirus verdict. Requests and uploads are not finished analyses. Stored results keep their original age; missing records do not prove that no earlier request occurred."
  },
  "analysisScope_hash": {
    "message": "File hash reputation"
  },
  "analysisScope_file": {
    "message": "File submission"
  },
  "analysisScope_url": {
    "message": "URL analysis"
  },
  "analysisScope_domain": {
    "message": "Domain reputation"
  },
  "analysisScope_ip": {
    "message": "Public IP reputation"
  },
  "analysisScope_report": {
    "message": "Analysis report"
  },
  "analysisState_running": {
    "message": "Requested · no finished result yet"
  },
  "analysisState_checked": {
    "message": "Result received"
  },
  "analysisState_received": {
    "message": "Response received · verdict unavailable"
  },
  "analysisState_submitted": {
    "message": "Submission accepted · analysis not confirmed complete"
  },
  "analysisState_not_found": {
    "message": "No provider record found"
  },
  "analysisState_failed": {
    "message": "Request failed · no new verdict"
  },
  "analysisState_incomplete": {
    "message": "No completed analysis recorded"
  },
  "analysisSource_remote": {
    "message": "External service contacted"
  },
  "analysisSource_cache": {
    "message": "Memory cache · no new provider request"
  },
  "analysisSource_stored": {
    "message": "Stored external observation"
  },
  "analysisSource_attempt": {
    "message": "Request attempt · response not confirmed"
  },
  "analysisVerdict_unknown": {
    "message": "Verdict unavailable"
  },
  "analysisVerdict_none": {
    "message": "Available findings: no detection (no safety guarantee)"
  },
  "analysisVerdict_suspicious": {
    "message": "Available findings include suspicious indicators"
  },
  "analysisVerdict_malicious": {
    "message": "Available findings include a threat detection"
  },
  "analysisReason_unconfigured": {
    "message": "Currently not configured"
  },
  "analysisReason_disabled": {
    "message": "New external requests disabled"
  },
  "analysisReason_permission": {
    "message": "Host permission missing for new requests"
  },
  "analysisReason_authorization": {
    "message": "No automatic authorization for this message / manual mode"
  },
  "analysisReason_policy": {
    "message": "Not permitted by the current privacy tier"
  },
  "analysisReason_on_action": {
    "message": "Runs only after an explicit link action"
  },
  "analysisReason_unrecorded": {
    "message": "No check recorded for this message"
  },
  "analysisUnavailable": {
    "message": "Analysis sources currently unavailable"
  },
  "analysisModeUnknown": {
    "message": "Analysis status not yet recorded"
  },
  "analysisModeRunning": {
    "message": "External request running · result pending"
  },
  "analysisModeSubmitted": {
    "message": "Submitted externally · analysis not yet complete"
  },
  "analysisModeIncomplete": {
    "message": "External check incomplete · completion not confirmed"
  },
  "analysisModePartial": {
    "message": "External results available · some requests failed"
  },
  "analysisModeFailed": {
    "message": "External request failed · no usable result recorded"
  },
  "analysisModeResults": {
    "message": "External responses available · see checks below"
  },
  "analysisResourceMessage": {
    "message": "Message context / transport reputation"
  },
  "analysisResourceAttachment": {
    "message": "Attachment"
  },
  "analysisResourceLink": {
    "message": "Link"
  },
  "analysisResourceUnknown": {
    "message": "Earlier summary · resource not recorded"
  },
  "analysisTruncated": {
    "message": "Some resource details were omitted because the local display limit was reached."
  },
  "analysisResources": {
    "message": "Resources in this message"
  },
  "analysisResourceLocal": {
    "message": "Attachment stored with the message · not proof of an antivirus scan"
  },
  "analysisResourceTarget": {
    "message": "Linked destination · loading remote content is not proof of an external analysis"
  },
  "analysisResourceNoExternal": {
    "message": "No external check recorded for this resource"
  },
  "analysisContextChanged": {
    "message": "The message context changed. Close and reopen the popup before submitting again."
  },
  "analysisLocalIncomplete": {
    "message": "Local analysis is incomplete: some message content is unavailable."
  },
  "analysisLocalUnavailable": {
    "message": "Local analysis is unavailable: the message could not be read."
  },
  "analysisHistoryTitle": {
    "message": "Stored history · association unconfirmed"
  },
  "analysisHistoryWarning": {
    "message": "These historical records may belong to another message with the same Message-ID. They do not confirm a check of this message."
  },
  "analysisPersistenceFailed": {
    "message": "New source observations could not be saved. Existing history was retained."
  },
  "analysisReportArchiveBlocked": {
    "message": "A report update could not be saved. Earlier protocols were retained."
  },
  "sourceExportOpen": {
    "message": "Preview analysis source report"
  },
  "sourceExportTitle": {
    "message": "Analysis source report"
  },
  "sourceExportIntro": {
    "message": "Create a local snapshot of the recorded checks. This does not run a new analysis. Current observations and stored history with unconfirmed association are kept separate."
  },
  "sourceExportPrivacy": {
    "message": "Includes services, states, verdicts and exact observation times. Excludes URLs, filenames, hashes, IPs, keys, message text and internal identifiers. Resource numbers apply only within this report. This is not a complete history or an authenticated record. Nothing is sent automatically. Review before sharing."
  },
  "sourceExportCancel": {
    "message": "Discard preview"
  },
  "sourceExportContentLabel": {
    "message": "Report preview (JSON)"
  },
  "sourceExportUnavailable": {
    "message": "The message context is no longer available. Reopen the report from its message toolbar popup."
  },
  "sourceExportChanged": {
    "message": "The recorded state changed. Create a new preview before saving."
  },
  "sourceExportReady": {
    "message": "Review the preview before saving or sharing."
  },
  "sourceExportRequested": {
    "message": "Save requested. Check completion in Thunderbird downloads."
  },
  "sourceExportFailed": {
    "message": "The report was not saved. Create a new preview to try again."
  },
  "analysisHistoryPages": {
    "message": "History pages"
  },
  "analysisHistoryEntries": {
    "message": "Entries"
  },
  "analysisHistoryFlagged": {
    "message": "Suspicious or malicious historical finding · association unconfirmed"
  },
  "analysisHistoryFindWarning": {
    "message": "Show first historical warning"
  },
  "analysisCurrentFindWarning": {
    "message": "Show strongest current finding"
  },
  "reportDisplayFailed": {
    "message": "A stored report could not be displayed. Other results remain available."
  },
  "reportFieldsUnavailable": {
    "message": "Some report details have an unsupported format and could not be displayed."
  },
  "analysisStoredDataIncomplete": {
    "message": "Some stored analysis data could not be read. Other results remain available."
  },
  "analysisModeResponses": {
    "message": "Responses received · no assessable verdict available"
  },
  "analysisModeResponsesFailed": {
    "message": "Responses received without an assessable verdict · some requests failed"
  },
  "analysisCurrentAvailability": {
    "message": "For new requests"
  },
  "reasonMaliciousIp": {
    "message": "Malicious server IP address detected ($IP$)",
    "placeholders": {
      "ip": {
        "content": "$1"
      }
    }
  },
  "threatIntelTitle": {
    "message": "External Threat Indicators (URLhaus & IP Reputation)"
  },
  "threatIntelUrlhaus": {
    "message": "URLhaus – Known malware domains detected: $DOMAINS$",
    "placeholders": {
      "domains": {
        "content": "$1"
      }
    }
  },
  "threatIntelIpReputation": {
    "message": "IP Reputation ($PROVIDER$) – Suspicious server IPs: $IPS$",
    "placeholders": {
      "provider": {
        "content": "$1"
      },
      "ips": {
        "content": "$2"
      }
    }
  },
  "urlscanHeading": {
    "message": "urlscan.io Results:"
  },
  "urlscanStatus": {
    "message": "Status: $STATUS$",
    "placeholders": {
      "status": {
        "content": "$1"
      }
    }
  },
  "hybridReportLink": {
    "message": "Open full report on Hybrid Analysis"
  },
  "hybridProviderMessage": {
    "message": "Provider message: $MESSAGE$",
    "placeholders": {
      "message": {
        "content": "$1"
      }
    }
  },
  "hybridRateLimited": {
    "message": "The Hybrid Analysis rate limit or quota was reached. Please try again later."
  },
  "reasonArchivedMaliciousAttachment": {
    "message": "Historical finding ($OBSERVED$). $PROVIDER$ classified attachment “$NAME$” as malicious.",
    "placeholders": {
      "name": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      },
      "observed": {
        "content": "$3"
      }
    }
  },
  "reasonArchivedSuspiciousAttachment": {
    "message": "Historical finding ($OBSERVED$). $PROVIDER$ classified attachment “$NAME$” as suspicious.",
    "placeholders": {
      "name": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      },
      "observed": {
        "content": "$3"
      }
    }
  },
  "reasonMaliciousAttachment": {
    "message": "Attachment \"$NAME$\" was classified as malicious by $PROVIDER$.",
    "placeholders": {
      "name": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      }
    }
  },
  "reasonSuspiciousAttachment": {
    "message": "Attachment \"$NAME$\" was classified as suspicious by $PROVIDER$.",
    "placeholders": {
      "name": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      }
    }
  },
  "urlscanReportLink": {
    "message": "Open full report on urlscan.io"
  },
  "hybridLinkVerdictStatus": {
    "message": "Hybrid Analysis: $STATUS$",
    "placeholders": {
      "status": {
        "content": "$1"
      }
    }
  },
  "reasonMaliciousLinkVerdict": {
    "message": "Link \"$URL$\" was classified as malicious by $PROVIDER$.",
    "placeholders": {
      "url": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      }
    }
  },
  "reasonSuspiciousLinkVerdict": {
    "message": "Link \"$URL$\" was classified as suspicious by $PROVIDER$.",
    "placeholders": {
      "url": {
        "content": "$1"
      },
      "provider": {
        "content": "$2"
      }
    }
  },
  "urlscanErrorDetails": {
    "message": "Reason: $DETAILS$",
    "placeholders": {
      "details": {
        "content": "$1"
      }
    }
  },
  "urlscanRateLimited": {
    "message": "The urlscan.io rate limit or quota was reached. Please try again later."
  },
  "urlscanInvalidKey": {
    "message": "Invalid or unauthorized urlscan.io API key."
  },
  "urlscanTimeoutDetails": {
    "message": "The result was not ready within the polling window. The accepted scan can be checked again without a new submission."
  },
  "urlscanDomainUnresolvable": {
    "message": "Domain could not be resolved by urlscan.io."
  },
  "hybridNotFound": {
    "message": "Element not yet recorded in Hybrid Analysis (no previous analysis found)."
  },
  "virustotalNotFound": {
    "message": "Element not yet recorded in VirusTotal database."
  },
  "virustotalRateLimited": {
    "message": "The VirusTotal rate limit or quota was reached. Please try again later."
  },
  "virustotalInvalidKey": {
    "message": "Invalid or unauthorized VirusTotal API key."
  },
  "abuseipdbRateLimited": {
    "message": "The AbuseIPDB rate limit or quota was reached. Please try again later."
  },
  "abuseipdbInvalidKey": {
    "message": "Invalid or unauthorized AbuseIPDB API key."
  },
  "urlhausRateLimited": {
    "message": "The URLhaus rate limit or quota was reached. Please try again later."
  },
  "urlhausInvalidKey": {
    "message": "Invalid or unauthorized URLhaus API key."
  },
  "testApiKeyButton": {
    "message": "Test connection"
  },
  "testApiKeyTesting": {
    "message": "Testing connection…"
  },
  "testApiKeyValid": {
    "message": "Request accepted. This does not confirm upload rights or remaining quota."
  },
  "testApiKeyInvalid": {
    "message": "Connection failed: Invalid API key."
  },
  "testApiKeyRateLimited": {
    "message": "Rate limit or quota reached. Please try again later."
  },
  "testApiKeyError": {
    "message": "Connection test failed."
  },
  "testApiKeyEmpty": {
    "message": "Please enter an API key first."
  },
  "testApiKeyPermissionDenied": {
    "message": "Permission to connect to service host was denied."
  },
  "testApiKeySelectProvider": {
    "message": "Please select an IP reputation provider first."
  },
  "rateLimitWithWait": {
    "message": "Rate limit or quota reached. Please try again in $SECONDS$ seconds.",
    "placeholders": {
      "seconds": {
        "content": "$1"
      }
    }
  },
  "checkOutcome_rate_limited": {
    "message": "Rate limit reached"
  },
  "checkOutcome_invalid_key": {
    "message": "Invalid API key"
  },
  "auditErrorCode": {
    "message": "Error code"
  },
  "auditErrorDetails": {
    "message": "Error details"
  },
  "auditRetryAfter": {
    "message": "Wait time"
  },
  "auditRetryAfterSeconds": {
    "message": "$SECONDS$ seconds",
    "placeholders": {
      "seconds": {
        "content": "$1"
      }
    }
  },
  "securityTitle": {
    "message": "Administration and link protection"
  },
  "securityScope": {
    "message": "Local to this Thunderbird profile. Does not prevent profile changes, disabling the add-on or opening copied links elsewhere."
  },
  "securityAdminPassword": {
    "message": "Administrator password (12+ characters; leave blank to keep)"
  },
  "securityApprovalPassword": {
    "message": "Separate link approval password (12+ characters; leave blank to keep)"
  },
  "securityThreshold": {
    "message": "Require approval at risk score (0–100, inclusive)"
  },
  "securityEnablePolicy": {
    "message": "Enable enforced link protection"
  },
  "securityUnknownApproval": {
    "message": "Require approval for incomplete checks too"
  },
  "securityUnlock": {
    "message": "Unlock settings"
  },
  "securitySave": {
    "message": "Save protection settings"
  },
  "securityLock": {
    "message": "Lock now"
  },
  "securityDisable": {
    "message": "Remove settings password"
  },
  "securityRecovery": {
    "message": "Recovery code"
  },
  "securityRecover": {
    "message": "Reset admin password using code"
  },
  "securityStopTransfers": {
    "message": "Stop external transfers"
  },
  "securityLocked": {
    "message": "Settings locked. Enter administrator password to unlock."
  },
  "securityUnlocked": {
    "message": "Settings unlocked; lock after five minutes without activity."
  },
  "securityOptional": {
    "message": "Password protection is optional and currently off. Without an approval password, protected links stay blocked."
  },
  "securityError": {
    "message": "Operation refused. Check your password, session and input."
  },
  "securityWait": {
    "message": "Too many attempts. Wait before retrying."
  },
  "securityLength": {
    "message": "Use at least twelve characters and distinct passwords."
  },
  "securityRecoverySave": {
    "message": "Save this one-time recovery code separately. It will not be shown again:"
  },
  "securitySaved": {
    "message": "Protection settings saved."
  },
  "securityDisableConfirm": {
    "message": "Remove the settings password? Link protection remains configured."
  },
  "securityStopped": {
    "message": "External transfers stopped."
  },
  "securityApprovalTitle": {
    "message": "Approve potentially dangerous content"
  },
  "securityConfirmDanger": {
    "message": "I want to open this potentially dangerous content anyway."
  },
  "securityApproveOnce": {
    "message": "Approve and open once"
  },
  "securityExpired": {
    "message": "Approval expired or context changed. Start again from the message."
  },
  "securityOpened": {
    "message": "Thunderbird accepted the opening request."
  },
  "securityApprovalFailed": {
    "message": "Opening refused. Check the password or restart the expired approval from the message."
  },
  "providerTestDisclosure": {
    "message": "This sends your API key and fixed test data to the selected provider, without message content. A successful read test does not verify uploads or available quota. Continue?"
  },
  "analysisSimple": {
    "message": "Overview"
  },
  "analysisExpert": {
    "message": "Technical details"
  },
  "analysisSimpleNone": {
    "message": "No suspicious signs detected"
  },
  "analysisSimpleCaution": {
    "message": "Suspicion"
  },
  "analysisSimpleDanger": {
    "message": "Malicious finding"
  },
  "analysisSimpleIncomplete": {
    "message": "Check incomplete"
  },
  "analysisScoreExplanation": {
    "message": "Risk score is a rule-based assessment, not a probability or safety guarantee."
  },
  "analysisSimpleBasis": {
    "message": "Services with findings / unavailable"
  },
  "analysisProviderSetup": {
    "message": "Provider access and data disclosure"
  },
  "analysisProviderConfigured": {
    "message": "Key configured; storing it does not start a scan."
  },
  "analysisProviderNoKey": {
    "message": "No key configured"
  },
  "analysisDataHash": {
    "message": "File fingerprint (SHA-256)"
  },
  "analysisDataFile": {
    "message": "Complete attachment"
  },
  "analysisDataUrl": {
    "message": "Complete URL; may contain confidential tokens"
  },
  "analysisDataDomain": {
    "message": "Link domain"
  },
  "analysisDataIp": {
    "message": "Public IP from message headers"
  },
  "analysisDataReport": {
    "message": "Report identifier"
  },
  "analysisApprovalRequired": {
    "message": "Additional approval required; cancel or request an administrator."
  },
  "analysisContinueWarning": {
    "message": "Review the reasons before continuing. You can cancel."
  },
  "analysisConflict": {
    "message": "Providers disagree; concerning findings take priority."
  },
  "analysisExportSensitive": {
    "message": "Review before export: technical details may identify message resources."
  },
  "scanActions": {
    "message": "External checks"
  },
  "scanStart": {
    "message": "Check now"
  },
  "scanRepeat": {
    "message": "Check again"
  },
  "scanRefresh": {
    "message": "Refresh results"
  },
  "scanRunning": {
    "message": "External check in progress"
  },
  "scanProgress": {
    "message": "Checks processed",
    "description": "Progress indicator label. The count shows completed processing, regardless of the individual check result."
  },
  "scanMigrationNotice": {
    "message": "Choose an automatic scan mode in settings. Until then, previous sender and manual rules apply."
  },
  "scanState_idle": {
    "message": "No scan job is active in this view."
  },
  "scanState_queued": {
    "message": "Check accepted; waiting to start"
  },
  "scanState_running": {
    "message": "External check in progress"
  },
  "scanState_completed": {
    "message": "Check completed"
  },
  "scanState_pending": {
    "message": "Provider is still processing; refresh results"
  },
  "scanState_incomplete": {
    "message": "Check incomplete; some results are missing"
  },
  "scanState_failed": {
    "message": "Check failed; try again"
  },
  "scanState_blocked": {
    "message": "No external check started; see requirements below"
  },
  "analysisReason_manual": {
    "message": "Manual mode"
  },
  "analysisReason_sender": {
    "message": "Sender not approved"
  },
  "analysisReason_links_disabled": {
    "message": "Automatic link analysis off"
  },
  "analysisReason_no_resources": {
    "message": "No matching resources"
  },
  "analysisReason_quota": {
    "message": "Quota reached; wait before retrying"
  },
  "analysisReason_running": {
    "message": "Provider is processing"
  },
  "analysisReason_provider_error": {
    "message": "Provider request failed"
  },
  "scanModeLabel": {
    "message": "Automatic external scans"
  },
  "scanModeKeep": {
    "message": "Keep previous setting (choose a mode)"
  },
  "scanModeAll": {
    "message": "All opened messages"
  },
  "scanModeSenders": {
    "message": "Approved senders only"
  },
  "scanModeManual": {
    "message": "Manual only"
  },
  "scanModeHelp": {
    "message": "Automatic checks send only hashes, domains and public IP addresses. Full links and attachments require individual confirmation. Unopened messages stay local."
  },
  "assessmentCompletion": {
    "message": "Processing status"
  },
  "assessmentCompletion_pending": {
    "message": "Provider is still processing"
  },
  "assessmentCompletion_complete": {
    "message": "Report retrieval complete"
  },
  "assessmentCompletion_unknown": {
    "message": "No conclusive assessment available"
  },
  "assessmentCompletion_failed": {
    "message": "Technical processing failed"
  },
  "assessmentConflict": {
    "message": "Different partial assessments; the strongest finding determines the action."
  },
  "assessmentSignals": {
    "message": "Assessment basis"
  },
  "assessmentJob": {
    "message": "Provider job ID"
  },
  "assessmentSignal_verdict": {
    "message": "Provider verdict"
  },
  "assessmentSignal_scanner": {
    "message": "Scanner finding"
  },
  "assessmentSignal_threat_score": {
    "message": "Original threat score"
  },
  "assessmentSignal_multiscan_result": {
    "message": "Original multiscan result"
  },
  "assessmentSignal_threat_level": {
    "message": "Original threat level"
  },
  "assessmentSignal_whitelist": {
    "message": "Provider whitelist indication"
  },
  "assessmentSignal_overall": {
    "message": "urlscan overall assessment"
  },
  "assessmentSignal_urlscan": {
    "message": "urlscan engine assessment"
  },
  "assessmentSignal_engines": {
    "message": "Other engine findings"
  },
  "assessmentSignal_brand": {
    "message": "Brand indication; does not determine risk by itself"
  },
  "assessmentSignal_report": {
    "message": "Report state"
  },
  "assessmentOriginal": {
    "message": "Original provider verdict"
  },
  "hybridExpertTitle": {
    "message": "API v2 report details"
  },
  "hybridExpertScope": {
    "message": "Only fields actually received are shown. A Quick Scan does not prove a full sandbox execution. Missing data is not a negative finding. URLs omit credentials, query strings and fragments; command lines and raw reports are not displayed. Opening these details sends no request."
  },
  "hybridExpertMissing": {
    "message": "Not supplied in this report"
  },
  "hybridExpertYes": {
    "message": "Yes"
  },
  "hybridExpertNo": {
    "message": "No"
  },
  "hybridExpert_identity": {
    "message": "File and resource identity"
  },
  "hybridExpert_assessment": {
    "message": "Original assessment and processing"
  },
  "hybridExpert_scanners": {
    "message": "Scanner results"
  },
  "hybridExpert_antivirus": {
    "message": "Individual antivirus detections"
  },
  "hybridExpert_reports": {
    "message": "Referenced sandbox reports"
  },
  "hybridExpert_counts": {
    "message": "Reported totals"
  },
  "hybridExpert_signatures": {
    "message": "Behavioral signatures"
  },
  "hybridExpert_mitre": {
    "message": "MITRE ATT&CK"
  },
  "hybridExpert_network": {
    "message": "Network indicators"
  },
  "hybridExpert_processes": {
    "message": "Processes"
  },
  "hybridExpert_extracted": {
    "message": "Extracted files"
  },
  "hybridExpert_certificates": {
    "message": "Certificates"
  },
  "hybridExpertEmpty": {
    "message": "Supplied as an empty list; no entries reported"
  },
  "securityPasswordHelp": {
    "message": "Optional protection for this profile. Use different passwords of at least twelve characters for administration and link approval. Leave new password fields empty to keep existing passwords. Save the one-time recovery code separately."
  },
  "securityAdminConfirm": {
    "message": "Confirm new administrator password"
  },
  "securityApprovalConfirm": {
    "message": "Confirm new link approval password"
  },
  "securityRecoveryPassword": {
    "message": "New administrator password for recovery"
  },
  "securityApprovalConfigured": {
    "message": "A link approval password is configured; it can be replaced but never displayed."
  },
  "securityApprovalMissing": {
    "message": "No link approval password is configured. Links requiring password approval remain blocked."
  },
  "securityConfirmMismatch": {
    "message": "The new passwords and their confirmations do not match."
  },
  "securityUnlockPassword": {
    "message": "Current administrator password"
  },
  "displaySettingsTitle": {
    "message": "Analysis display"
  },
  "displaySettingsHelp": {
    "message": "Display preferences do not change scans, external transfers, scores or link protection. You can still switch between overview and expert view while reading results."
  },
  "displayDefaultView": {
    "message": "Default view for message and popup"
  },
  "displayHybridDetails": {
    "message": "Show the additional Hybrid API report sections"
  },
  "displaySave": {
    "message": "Save display preferences"
  },
  "displaySaved": {
    "message": "Display preferences saved."
  },
  "urlscanDnsError": {
    "message": "The provider could not resolve the target domain."
  },
  "urlscanInvalidRequest": {
    "message": "The provider rejected invalid submission parameters."
  },
  "urlscanSubmissionRejected": {
    "message": "The provider rejected the submission; the response does not establish a DNS failure."
  },
  "analysisQuotaReset": {
    "message": "Reported quota reset"
  },
  "analysisRetryAt": {
    "message": "Earliest retry"
  },
  "analysisLocalBackoff": {
    "message": "This attempt was deferred locally; no new provider request was sent."
  },
  "scanState_deferred": {
    "message": "Analysis deferred: all background slots are occupied. Retry after another analysis finishes."
  },
  "scanCoverage": {
    "message": "Some resources were not checked."
  },
  "scanCoverageAttachments": {
    "message": "Attachments prepared"
  },
  "scanCoverageLinks": {
    "message": "Links selected"
  },
  "scanCoverage_read_failed": {
    "message": "An attachment could not be read or hashed."
  },
  "scanCoverage_size_limit": {
    "message": "An attachment exceeds the 25 MiB scan limit."
  },
  "scanCoverage_resource_limit": {
    "message": "The scan resource limit was reached."
  },
  "scanCoverage_inventory_incomplete": {
    "message": "The attachment inventory is incomplete."
  },
  "scanFailure_source_capacity": {
    "message": "Source history is full. This check did not start; existing records were retained."
  },
  "scanFailure_cancelled": {
    "message": "The check was cancelled. No completed result is implied."
  },
  "scanFailure_timeout": {
    "message": "The check timed out. Results remain incomplete."
  },
  "scanFailure_scan_failed": {
    "message": "The check could not finish. Existing records were retained."
  },
  "localProtectionProfileExport": {
    "message": "Export protection settings"
  },
  "localProfileYes": {
    "message": "Yes"
  },
  "localProfileNo": {
    "message": "No"
  },
  "localProtectionLegacyHelp": {
    "message": "Older protection profiles cannot expand the automatic scan scope or turn on URL submission. The preview shows the effective result."
  },
  "analysisPersistence_snapshot_invalid": {
    "message": "The existing source history cannot be read and was preserved unchanged."
  },
  "analysisPersistence_snapshot_collision": {
    "message": "A storage conflict prevented the source history from being extended."
  },
  "analysisPersistence_snapshot_count": {
    "message": "The source archive for this message has reached its entry limit."
  },
  "analysisPersistence_snapshot_bytes": {
    "message": "The source archive for this message has reached its storage limit."
  },
  "analysisPersistence_storage_failed": {
    "message": "Access to local storage failed."
  },
  "analysisSimpleDocumentationIncomplete": {
    "message": "Findings available • documentation incomplete"
  },
  "apiDebugTitle": {
    "message": "API debug mode"
  },
  "apiDebugHelp": {
    "message": "Capture new API attempts locally to diagnose failures. Enable, reproduce the failure, then preview or export the report. Admin unlock is required when an admin password is set. Keys, private URLs, message contents and raw bodies are omitted; reference IDs are pseudonymized. Up to 100 entries / 1 MiB are kept in memory for one hour and lost on restart. Disabling clears the report. No additional service request is made."
  },
  "apiDebugEnable": {
    "message": "Enable API diagnostics"
  },
  "apiDebugSave": {
    "message": "Save debug setting"
  },
  "apiDebugPreview": {
    "message": "Preview debug report"
  },
  "apiDebugExport": {
    "message": "Export debug report"
  },
  "apiDebugClear": {
    "message": "Clear debug report"
  },
  "apiDebugSaved": {
    "message": "Debug setting saved. Previous diagnostics cleared."
  },
  "apiDebugCleared": {
    "message": "Debug report cleared."
  },
  "apiDebugFailed": {
    "message": "Debug operation failed. Unlock administration and try again."
  },
  "apiDebugFailureHint": {
    "message": "For a detailed failure report, enable API debug mode in settings, reproduce the check and export the debug report."
  },
  "urlscanResultGone": {
    "message": "This result was deleted by urlscan.io. Updating cannot restore it; a new submission requires an explicit scan."
  },
  "apiDebugOpen": {
    "message": "Open API diagnostics"
  },
  "diagTitle": {
    "message": "API diagnostics"
  },
  "diagHelp": {
    "message": "Filtered checks in local memory. Keys, private URLs and raw content remain hidden. HTTP success is not a completed safety verdict. Only steps recorded after activation are available."
  },
  "diagOff": {
    "message": "Debug mode is off. Enable it in settings."
  },
  "diagEmpty": {
    "message": "No matching records."
  },
  "diagPause": {
    "message": "Pause view"
  },
  "diagResume": {
    "message": "Resume view"
  },
  "diagPaused": {
    "message": "View paused; recording remains active."
  },
  "diagActive": {
    "message": "Recording active; refreshing once per second."
  },
  "diagProvider": {
    "message": "Provider"
  },
  "diagState": {
    "message": "State"
  },
  "diagPurpose": {
    "message": "Operation type"
  },
  "diagFrom": {
    "message": "From"
  },
  "diagTo": {
    "message": "To"
  },
  "diagAll": {
    "message": "All"
  },
  "diagRuns": {
    "message": "Check flows"
  },
  "diagDetails": {
    "message": "Selected flow details"
  },
  "diagDropped": {
    "message": "Dropped records or steps"
  },
  "diagNoHttp": {
    "message": "No HTTP call recorded for this flow."
  },
  "diagNotCaptured": {
    "message": "Not captured"
  },
  "diagTimeline": {
    "message": "Timeline"
  },
  "diagRequest": {
    "message": "Filtered request"
  },
  "diagResponse": {
    "message": "Transport and filtered response"
  },
  "diagReset": {
    "message": "Reset filters"
  },
  "diagTruncated": {
    "message": "This flow was truncated due to recording limits."
  },
  "diag_phase_precondition": {
    "message": "Prerequisites"
  },
  "diag_phase_queue": {
    "message": "Queue"
  },
  "diag_phase_attempt": {
    "message": "Send attempt"
  },
  "diag_phase_response": {
    "message": "HTTP response / transport completion"
  },
  "diag_phase_parse": {
    "message": "JSON processing"
  },
  "diag_phase_assessment": {
    "message": "Assessment"
  },
  "diag_phase_persistence": {
    "message": "Persistence"
  },
  "diag_phase_cache": {
    "message": "Cache hit"
  },
  "diag_phase_wait": {
    "message": "Waiting"
  },
  "diag_phase_cancelled": {
    "message": "Cancelled"
  },
  "diag_phase_expired": {
    "message": "Recording expired without confirmed completion"
  },
  "diag_purpose_automatic": {
    "message": "Automatic check"
  },
  "diag_purpose_manual": {
    "message": "Manual check"
  },
  "diag_purpose_link": {
    "message": "Link check"
  },
  "diag_purpose_key_test": {
    "message": "Key test"
  },
  "diag_purpose_report": {
    "message": "Report request"
  },
  "diag_purpose_analysis": {
    "message": "Analysis"
  },
  "diag_state_running": {
    "message": "Running"
  },
  "diag_state_complete": {
    "message": "Operation finished"
  },
  "diag_state_pending": {
    "message": "Pending"
  },
  "diag_state_blocked": {
    "message": "Not started / blocked"
  },
  "diag_state_incomplete": {
    "message": "Incomplete"
  },
  "diag_state_failed": {
    "message": "Failed"
  },
  "diag_state_unconfirmed": {
    "message": "Completion unconfirmed"
  },
  "localScoreMessage": {
    "message": "Local message score"
  },
  "localScoreLink": {
    "message": "Local score for this link in the message"
  },
  "localScoreNoIndicators": {
    "message": "No local warning indicators found."
  },
  "localScoreIndicators": {
    "message": "Local warning indicators found. Review the reasons before opening."
  },
  "uploadSentLabel": {
    "message": "Upload sent"
  },
  "uploadSentUnassigned": {
    "message": "The upload was sent, but its result could not be assigned to this attachment. Close and reopen the popup before submitting again."
  },
  "hybridReportTitle": {
    "message": "Hybrid Analysis report"
  },
  "hybridReportIntro": {
    "message": "Read-only view of received results. Opening this report sends no provider request."
  },
  "hybridReportOpen": {
    "message": "View analysis report"
  },
  "hybridReportUnavailable": {
    "message": "Report unavailable. Reopen it from the current message."
  },
  "hybridReportTechnical": {
    "message": "Provider and connection details"
  },
  "hybridReportExplanation": {
    "message": "About this assessment"
  },
  "hybridReportSummary": {
    "message": "Assessment and provenance"
  },
  "hybridReportSnapshot": {
    "message": "Stored report snapshot; not a new scan"
  },
  "hybridReportScope": {
    "message": "Provider results and the local score are separate. Missing fields are not negative findings. Only available, bounded data is shown."
  },
  "hybridReportCopy": {
    "message": "Copy"
  },
  "hybridReportCopied": {
    "message": "Copied as text."
  },
  "hybridReportCopyFailed": {
    "message": "Could not copy. Select and copy the text manually."
  },
  "hybridReportAvailableOnly": {
    "message": "Rows in available data"
  },
  "hybridReportNoMatches": {
    "message": "No matching fields in available data."
  },
  "hybridReportAvailability": {
    "message": "Availability and limitations"
  },
  "hybridReportRun": {
    "message": "Analysis run"
  },
  "hybridReportSearch": {
    "message": "Search available fields"
  },
  "hybridReportReady": {
    "message": "Report loaded. No new scan was started."
  },
  "hybridReportResource_name": {
    "message": "Attachment name"
  },
  "hybridReportResource_url": {
    "message": "Bound target URL"
  },
  "hybridReportResource_sha256": {
    "message": "Resource SHA-256"
  },
  "hybridField_type": {
    "message": "File type"
  },
  "hybridField_type_short": {
    "message": "Short file type"
  },
  "hybridField_size": {
    "message": "Size in bytes"
  },
  "hybridField_last_file_name": {
    "message": "Last file name"
  },
  "hybridField_submit_name": {
    "message": "Submission name"
  },
  "hybridField_url_analysis": {
    "message": "URL analysis"
  },
  "hybridField_target_url": {
    "message": "Provider target URL (may be shortened)"
  },
  "hybridField_id": {
    "message": "Response ID (type unspecified)"
  },
  "hybridField_job_id": {
    "message": "Sandbox job ID"
  },
  "hybridField_submission_id": {
    "message": "Submission ID"
  },
  "hybridField_state": {
    "message": "Provider state"
  },
  "hybridField_finished": {
    "message": "Finished"
  },
  "hybridField_verdict": {
    "message": "Provider verdict"
  },
  "hybridField_threat_score": {
    "message": "Hybrid Analysis threat score"
  },
  "hybridField_threat_level": {
    "message": "Provider threat level"
  },
  "hybridField_multiscan_result": {
    "message": "Multiscan result (provider value)"
  },
  "hybridField_av_detect": {
    "message": "AV detection value (provider value)"
  },
  "hybridField_whitelisted": {
    "message": "Provider whitelist entry"
  },
  "hybridField_vx_family": {
    "message": "Provider malware family"
  },
  "hybridField_classification_tags": {
    "message": "Classification tags"
  },
  "hybridField_tags": {
    "message": "Tags"
  },
  "hybridField_analysis_start_time": {
    "message": "Analysis start time"
  },
  "hybridField_environment_id": {
    "message": "Environment ID"
  },
  "hybridField_environment_description": {
    "message": "Sandbox environment"
  },
  "hybridField_error_type": {
    "message": "Provider error type"
  },
  "hybridField_error_origin": {
    "message": "Provider error origin"
  },
  "hybridField_name": {
    "message": "Name"
  },
  "hybridField_status": {
    "message": "Status"
  },
  "hybridField_progress": {
    "message": "Progress (provider value)"
  },
  "hybridField_positives": {
    "message": "Positive detections"
  },
  "hybridField_total": {
    "message": "Total checks"
  },
  "hybridField_percent": {
    "message": "Percentage (provider value)"
  },
  "hybridField_scan_time": {
    "message": "Scan duration (provider unit)"
  },
  "hybridField_scan_date": {
    "message": "Scan date"
  },
  "hybridField_product": {
    "message": "Scanner product"
  },
  "hybridField_version": {
    "message": "Scanner version"
  },
  "hybridField_update": {
    "message": "Scanner update"
  },
  "hybridField_total_network_connections": {
    "message": "Network connections"
  },
  "hybridField_total_processes": {
    "message": "Processes"
  },
  "hybridField_total_signatures": {
    "message": "Signatures"
  },
  "hybridField_category": {
    "message": "Category"
  },
  "hybridField_attck_id": {
    "message": "MITRE ATT&CK technique ID"
  },
  "hybridField_tactic": {
    "message": "MITRE ATT&CK tactic"
  },
  "hybridField_technique": {
    "message": "MITRE ATT&CK technique"
  },
  "hybridField_description": {
    "message": "Description"
  },
  "hybridField_domains": {
    "message": "Observed domain"
  },
  "hybridField_hosts": {
    "message": "Observed host"
  },
  "hybridField_compromised_hosts": {
    "message": "Compromised host (provider claim)"
  },
  "hybridField_domain": {
    "message": "Domain"
  },
  "hybridField_host": {
    "message": "Host"
  },
  "hybridField_ip": {
    "message": "IP address"
  },
  "hybridField_port": {
    "message": "Port"
  },
  "hybridField_protocol": {
    "message": "Protocol"
  },
  "hybridField_country": {
    "message": "Country"
  },
  "hybridField_asn": {
    "message": "Autonomous system number"
  },
  "hybridField_uid": {
    "message": "Process UID"
  },
  "hybridField_process_id": {
    "message": "Process ID (PID)"
  },
  "hybridField_parent_uid": {
    "message": "Parent process UID"
  },
  "hybridField_file_path": {
    "message": "File path"
  },
  "hybridField_subject": {
    "message": "Certificate subject"
  },
  "hybridField_issuer": {
    "message": "Certificate issuer"
  },
  "hybridField_valid_from": {
    "message": "Valid from"
  },
  "hybridField_valid_until": {
    "message": "Valid until"
  },
  "hybridField_serial_number": {
    "message": "Certificate serial number"
  },
  "hybridField_sha256": {
    "message": "SHA-256"
  },
  "hybridField_sha1": {
    "message": "SHA-1"
  },
  "hybridField_md5": {
    "message": "MD5"
  },
  "hybridField_sha512": {
    "message": "SHA-512"
  },
  "hybridField_imphash": {
    "message": "Import hash"
  },
  "hybridReportResource_quickScanId": {
    "message": "Recorded Quick-Scan ID"
  },
  "analysisLocalOnly": {
    "message": "Checked locally only"
  },
  "analysisProviderFindingsCount": {
    "message": "Services with results"
  },
  "analysisProviderPendingCount": {
    "message": "Services pending"
  },
  "analysisProviderErrorsCount": {
    "message": "Services with errors"
  },
  "hybridReportSection": {
    "message": "Section"
  },
  "hybridReportAllSections": {
    "message": "All sections"
  },
  "hybridReportProcessing_complete": {
    "message": "Processing complete"
  },
  "hybridReportProcessing_pending": {
    "message": "Processing pending"
  },
  "hybridReportProcessing_failed": {
    "message": "Processing failed"
  },
  "hybridReportProcessing_unknown": {
    "message": "Processing status unknown"
  },
  "hybridReportRetrievedAt": {
    "message": "Report retrieved"
  },
  "hybridReportCapturedAt": {
    "message": "Snapshot created"
  },
  "hybridReportRetainedFinding": {
    "message": "Retained Hybrid Analysis finding for this resource"
  },
  "hybridReportSaved": {
    "message": "Saved Hybrid Analysis report"
  },
  "hybridReportCopyUtc": {
    "message": "Copy UTC"
  },
  "hybridReportWhy": {
    "message": "Why this assessment?"
  },
  "hybridReportMoreSignals": {
    "message": "Other assessment signals"
  },
  "hybridReportCompare": {
    "message": "Compare analysis runs"
  },
  "hybridReportSectionsWithData": {
    "message": "Sections with data"
  },
  "hybridReportAssessment": {
    "message": "Thundy assessment from Hybrid Analysis"
  },
  "hybridReportProvenance": {
    "message": "Source and timestamps"
  },
  "hybridReportProcessing_unconfirmed": {
    "message": "Finding available · completion unconfirmed"
  },
  "analysisOverviewOpenReport": {
    "message": "Open Hybrid report"
  },
  "analysisOverviewOpenFinding": {
    "message": "Show finding details"
  },
  "attachmentProtectionTitle": {
    "message": "Attachment protection"
  },
  "attachmentProtectionScope": {
    "message": "This rule applies when saving with Thundy. Thunderbird’s own attachment commands remain available."
  },
  "attachmentPolicyMode": {
    "message": "When threshold is reached"
  },
  "attachmentScoreThreshold": {
    "message": "Hybrid Analysis score threshold"
  },
  "attachmentUnknownSetting": {
    "message": "Attachments without a confirmed score"
  },
  "attachmentModeOff": {
    "message": "Off"
  },
  "attachmentModeWarn": {
    "message": "Warn"
  },
  "attachmentModeApproval": {
    "message": "Require approval"
  },
  "attachmentModeBlock": {
    "message": "Block"
  },
  "attachmentSaveWithThundy": {
    "message": "Save with Thundy"
  },
  "attachmentConfirmSave": {
    "message": "Save attachment"
  },
  "attachmentCancelSave": {
    "message": "Cancel"
  },
  "attachmentThresholdReached": {
    "message": "Hybrid score reaches the configured threshold."
  },
  "attachmentMalicious": {
    "message": "Hybrid Analysis classified this file as malicious."
  },
  "attachmentUnknown": {
    "message": "No confirmed score for this attachment."
  },
  "attachmentBlocked": {
    "message": "Saving with Thundy is blocked."
  },
  "attachmentNeedsApproval": {
    "message": "Enter the approval password to save this file."
  },
  "attachmentFailed": {
    "message": "Could not start saving the attachment."
  },
  "attachmentReadFailed": {
    "message": "Thundy could not read this attachment."
  },
  "attachmentContextChanged": {
    "message": "The message or attachment changed. Select the attachment again."
  },
  "attachmentRefresh": {
    "message": "Check saved findings again"
  },
  "attachmentFindingUnchanged": {
    "message": "The saved finding is unchanged."
  },
  "attachmentDecisionChanged": {
    "message": "The result or policy changed. Review the updated decision."
  },
  "attachmentSaveRequested": {
    "message": "Save request started."
  },
  "attachmentSaveCancelled": {
    "message": "Save cancelled."
  },
  "auditDecisionScore": {
    "message": "Decision score"
  },
  "linkHandoffPending": {
    "message": "The browser handoff was requested. Thunderbird has not confirmed it yet. You can close this dialog."
  },
  "linkPreflightTimeout": {
    "message": "The check could not be completed. Close this dialog and select the link again."
  },
  "attachmentArchivedFinding": {
    "message": "Historical Hybrid Analysis finding"
  },
  "attachmentCurrentFinding": {
    "message": "Current Hybrid Analysis finding"
  },
  "auditShare": {
    "message": "Export redacted audit"
  },
  "auditFullNotice": {
    "message": "The full audit contains private URLs and details. Share it only with authorized recipients."
  },
  "auditFullSave": {
    "message": "Export full audit"
  },
  "managedByCompany": {
    "message": "Managed by your organization"
  },
  "managedLocal": {
    "message": "Source: this Thunderbird profile"
  },
  "managedRevision": {
    "message": "Policy version"
  },
  "managedThreshold": {
    "message": "Threshold"
  },
  "managedPolicyInvalid": {
    "message": "The company policy is invalid. Contact your IT team."
  },
  "managedLinkBlocked": {
    "message": "Your organization blocked this link."
  },
  "attachmentOpenWithThundy": {
    "message": "Open with Thundy"
  },
  "attachmentConfirmOpen": {
    "message": "Open attachment"
  },
  "attachmentOpenScope": {
    "message": "Thundy checks this attachment before handing it to Thunderbird."
  },
  "attachmentOpenRequested": {
    "message": "Thunderbird accepted the request to open the attachment."
  },
  "attachmentOpenFailed": {
    "message": "The attachment could not be opened."
  },
  "reportingTitle": {
    "message": "Company security reports"
  },
  "reportingOff": {
    "message": "Automatic reporting is off."
  },
  "reportingNeedsConsent": {
    "message": "Reporting requires your consent and a send token."
  },
  "reportingNeedsPermission": {
    "message": "The reporting permission is missing. Enable reporting again to restore it."
  },
  "reportingReady": {
    "message": "Your organization can receive automatic reports."
  },
  "reportingQueued": {
    "message": "Pending reports:"
  },
  "reportingMalicious": {
    "message": "Malicious findings"
  },
  "reportingSuspicious": {
    "message": "Malicious findings and threshold violations"
  },
  "reportingConsent": {
    "message": "I agree to send the event ID, time, action, finding, decision and policy version to the company address shown above.",
    "description": "First-person consent for sending the listed event fields to the organization's configured address. Preserve each field and the destination."
  },
  "reportingConsentIndicators": {
    "message": "I agree to send the event ID, time, action, finding, decision, policy version, and link hostname or attachment SHA-256 to the company address shown above.",
    "description": "First-person consent including an indicator. Preserve the alternatives: link hostname or attachment SHA-256 hash."
  },
  "reportingToken": {
    "message": "Send token from your IT team"
  },
  "reportingActivate": {
    "message": "Enable reporting or replace token"
  },
  "reportingRevoke": {
    "message": "Withdraw consent and clear pending reports"
  },
  "reportingSetupFailed": {
    "message": "The reporting settings could not be applied."
  },
  "reportingAuthentication": {
    "message": "The server rejected the send token."
  },
  "reportingRejected": {
    "message": "The server rejected a report."
  },
  "reportingStorage": {
    "message": "Thundy could not read or write the reporting queue."
  },
  "reportingFull": {
    "message": "The queue is full. Reports may be lost."
  },
  "reportingExpired": {
    "message": "A report expired before delivery."
  },
  "reportingPrivacy": {
    "message": "With separate consent, Thundy sends details of qualifying attempts to open links or open or save attachments to the configured company address. Reports contain the event ID, time, action, finding, decision and policy version, plus an optional hostname or attachment SHA-256. Thundy queues pending reports locally for up to 24 hours. You can withdraw consent and delete the queue in Settings."
  },
  "reportingConsentDetails": {
    "message": "I also agree to send the decision reason, available scores, attachment filename, provider verdicts and available report references."
  },
  "reportingDetailsPrivacy": {
    "message": "Detailed reports may include the attachment filename and links to provider reports."
  },
  "analysisRunningHeading": {
    "message": "Check in progress"
  },
  "analysisLocalNoFinding": {
    "message": "No indicators in the local check"
  },
  "analysisLinksGroup": {
    "message": "Links"
  },
  "analysisAttachmentsGroup": {
    "message": "Attachments"
  },
  "protectionOpenAllowed": {
    "message": "Opening allowed"
  },
  "protectionSaveAllowed": {
    "message": "Saving allowed"
  },
  "protectionWarn": {
    "message": "Warning"
  },
  "protectionApproval": {
    "message": "Approval required"
  },
  "protectionRequestApproval": {
    "message": "Request approval"
  },
  "protectionBlocked": {
    "message": "Blocked"
  },
  "protectionMalicious": {
    "message": "A provider reported a malicious finding"
  },
  "protectionThreshold": {
    "message": "Protection threshold reached"
  },
  "protectionManagedThreshold": {
    "message": "Company threshold reached"
  },
  "protectionAttachmentAllowedReason": {
    "message": "The applicable settings allow this action."
  },
  "linkContextChanged": {
    "message": "The link or message changed during the check."
  },
  "auditPolicyBlocked": {
    "message": "Blocked by policy"
  },
  "reportingLastReceipt": {
    "message": "Last receipt confirmed by the server"
  },
  "reportingOldestPending": {
    "message": "Oldest pending report"
  },
  "addonLanguage": {
    "message": "Add-on language"
  },
  "addonLanguageSystem": {
    "message": "Follow Thunderbird language"
  },
  "addonLanguageSaved": {
    "message": "Language saved. Reopen Thundy views to use it there."
  },
  "addonLanguageFailed": {
    "message": "The language could not be saved."
  },
  "profilesOpenSource": {
    "message": "Open source"
  },
  "transferReview": {
    "message": "Review external submission",
    "description": "Opens a confirmation view before sending data to an external analysis provider."
  },
  "transferSend": {
    "message": "Send to provider"
  },
  "transferVisibility": {
    "message": "Visibility: Unlisted. Anyone with the report link can open it.",
    "description": "Unlisted describes discoverability. Possession of the link grants access to the report."
  },
  "transferAccepted": {
    "message": "The provider accepted the submission. The report may still be pending."
  },
  "transferFailed": {
    "message": "The external submission could not be completed."
  },
  "transferUsePopup": {
    "message": "Open the Thundy popup to review and approve a specific link or attachment."
  },
  "providerGrantAccess": {
    "message": "Grant access to this provider"
  },
  "sourceSessionOnly": {
    "message": "The source archive is full. The current source view is available for this session only."
  },
  "analysisReason_transfer_approval": {
    "message": "Full links and attachments require individual confirmation."
  },
  "analysisCompactDetails": {
    "message": "Inspection details"
  },
  "riskScoreFormula": {
    "message": "The local score adds points for the rules below and caps the sum at 100. Provider results are assessed separately."
  },
  "riskScoreNoPoints": {
    "message": "No local rules added points."
  },
  "riskScoreTotal": {
    "message": "Local calculation"
  },
  "riskLinkBrandRule": {
    "message": "At least one link domain resembles a known brand. This adds points once per assessment."
  },
  "reportingConsentDetections": {
    "message": "Reports can include malware names, categories, vendor signatures and brands identified in phishing reports."
  },
  "detectionKind_family": {
    "message": "Malware family"
  },
  "detectionKind_category": {
    "message": "Category"
  },
  "detectionKind_brand": {
    "message": "Impersonated brand"
  },
  "detectionKind_signature": {
    "message": "Vendor detection"
  },
  "detectionCategory_fraudulent_shop": {
    "message": "Fraudulent shop"
  },
  "detectionCategory_phishing_shop": {
    "message": "Phishing shop"
  },
  "detectionCategory_malware": {
    "message": "Malware"
  },
  "detectionCategory_virus": {
    "message": "Virus"
  },
  "detectionCategory_trojan": {
    "message": "Trojan"
  },
  "detectionCategory_ransomware": {
    "message": "Ransomware"
  },
  "detectionCategory_worm": {
    "message": "Worm"
  },
  "detectionCategory_spyware": {
    "message": "Spyware"
  },
  "detectionCategory_adware": {
    "message": "Adware"
  },
  "detectionCategory_backdoor": {
    "message": "Backdoor"
  },
  "detectionCategory_downloader": {
    "message": "Downloader"
  },
  "detectionCategory_dropper": {
    "message": "Dropper"
  },
  "detectionCategory_infostealer": {
    "message": "Infostealer"
  },
  "detectionCategory_rootkit": {
    "message": "Rootkit"
  },
  "detectionCategory_phishing": {
    "message": "Phishing"
  },
  "detectionCategory_scam": {
    "message": "Scam"
  },
  "analysisDetectionGrouping": {
    "message": "Group detections"
  }
};
    // End generated catalog data.
    const preferenceKey = 'thundyLocale';
    const listeners = new Set();
    const catalogs = new Map([['en', fallback]]);
    let preference = 'system';
    let selectedCatalog = null;
    let revision = 0;

    function nativeLocale() {
        try { return browser.i18n.getUILanguage() || 'en'; } catch (_) { return 'en'; }
    }
    function language() {
        if (selectedCatalog) return preference;
        const parts = nativeLocale().toLowerCase().split(/[-_]/);
        while (parts.length) {
            const candidate = parts.join('-');
            const code = Object.keys(languages).find(tag => tag.toLowerCase() === candidate);
            if (code) return code;
            parts.pop();
        }
        return 'en';
    }
    async function loadCatalog(code) {
        if (!Object.hasOwn(languages, code)) throw new Error('LOCALE_INVALID');
        if (catalogs.has(code)) return catalogs.get(code);
        const directory = code.replaceAll('-', '_');
        const response = await fetch(browser.runtime.getURL(`_locales/${directory}/messages.json`));
        if (!response.ok) throw new Error('LOCALE_UNAVAILABLE');
        const catalog = await response.json();
        catalogs.set(code, catalog);
        return catalog;
    }
    async function applyPreference(value) {
        const next = Object.hasOwn(languages, value) ? value : 'system';
        const request = ++revision;
        const catalog = next === 'system' ? null : await loadCatalog(next);
        if (request !== revision || preference === next) return;
        preference = next;
        selectedCatalog = catalog;
        for (const listener of listeners) listener();
    }
    async function start() {
        if (typeof browser === 'undefined' || !browser.storage?.local?.get) return;
        let pending;
        browser.storage.onChanged?.addListener?.((changes, area) => {
            if (area === 'local' && changes[preferenceKey]) pending = applyPreference(changes[preferenceKey].newValue).catch(() => {});
        });
        const request = revision;
        try {
            const stored = await browser.storage.local.get(preferenceKey);
            if (request === revision && stored?.[preferenceKey]) await applyPreference(stored[preferenceKey]);
            await pending;
        } catch (_) {}
    }
    const ready = start();

    function get(key, params = []) {
        const values = Array.isArray(params) ? params.map(String) : [String(params)];
        if (!selectedCatalog) {
            try { const text = browser.i18n.getMessage(key, values); if (text) return text; } catch (_) {}
        }
        const item = selectedCatalog?.[key] || fallback[key];
        if (!item) return key;
        return item.message.replace(/\$\$|\$([A-Z_][A-Z0-9_]*)\$|\$(\d+)/gi, (all, name, index) => {
            if (all === '$$') return '$';
            if (index) return values[Number(index) - 1] ?? '';
            const placeholder = item.placeholders && item.placeholders[name.toLowerCase()];
            if (!placeholder) return all;
            return placeholder.content.replace(/\$\$|\$(\d+)/g, (_, position) => position ? values[Number(position) - 1] ?? '' : '$');
        });
    }
    function initialize(root = document) {
        if (root.documentElement) root.documentElement.lang = language();
        for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = get(el.dataset.i18n);
        for (const attr of ['title', 'placeholder', 'aria-label']) {
            for (const el of root.querySelectorAll('[data-i18n-' + attr + ']')) el.setAttribute(attr, get(el.getAttribute('data-i18n-' + attr)));
        }
    }
    function addLanguageOptions(select) {
        for (const [code, label] of Object.entries(languages)) {
            const option = select.ownerDocument.createElement('option');
            option.value = code;
            option.lang = code;
            option.textContent = label;
            select.append(option);
        }
    }
    async function setPreference(value) {
        if (value !== 'system') await loadCatalog(value);
        await browser.storage.local.set({[preferenceKey]: value});
        await applyPreference(value);
    }
    if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', async () => {
        await ready;
        initialize();
        const picker = document.getElementById('addonLanguage');
        if (!picker) return;
        const status = document.getElementById('addonLanguageStatus');
        addLanguageOptions(picker);
        picker.value = preference;
        picker.disabled = false;
        picker.addEventListener('change', async () => {
            picker.disabled = true;
            try {
                await setPreference(picker.value);
                status.textContent = get('addonLanguageSaved');
            } catch (_) {
                picker.value = preference;
                status.textContent = get('addonLanguageFailed');
            } finally {
                picker.disabled = false;
                picker.focus();
            }
        });
    });
    function locale() {
        return selectedCatalog ? (preference === 'pt' ? 'pt-PT' : preference) : nativeLocale();
    }
    function number(value) {
        return typeof value === 'number' ? new Intl.NumberFormat(locale()).format(value) : value;
    }
    function date(value) {
        const parsed = new Date(value);
        return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short' }).format(parsed) : value;
    }
    return { get, initialize, number, date, language, addLanguageOptions, loadCatalog, ready,
        onChange: listener => listeners.add(listener) };
})();
