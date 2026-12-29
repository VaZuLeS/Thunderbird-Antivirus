// Message-view UI. Resolve labels in the extension before script injection.
async function injectIntoMessageDisplay(tabId, func, args = []) {
    if (tabId === undefined || tabId === null) return null;
    const injection = { target: { tabId }, func, args };
    try {
        return await browser.scripting.executeScript(injection);
    } catch (e) {
        Logger.warn('Injecting into the message display failed (please report with your Thunderbird version):', e);
        if (!injectionFailureReported) {
            injectionFailureReported = true;
            notify('notificationTitleError', 'notificationInjectionFailed');
        }
        return null;
    }
}

async function bindDisplayedAnalysisMessage(tabId, messageId) {
    await injectIntoMessageDisplay(tabId, function(id) {
        const bound = String(id);
        if (document.documentElement.dataset.thundyAnalysisMessage !== bound) {
            document.getElementById('thundy-scan-progress')?.remove();
            document.documentElement.dataset.thundyAnalysisMessage = bound;
        }
    }, [messageId]);
}

async function bindMessageAppearance(tabId) {
    if (typeof ThundyTheme === 'undefined' || typeof ThundyTheme.watch !== 'function') return;
    await injectIntoMessageDisplay(tabId, function() {
        if (document.__thundyMessageAppearance || !browser.runtime.connect) return;
        const hosts = ['thundy-link-dialog','thundy-threat-banner','thundy-auth-badge','thundy-optin-banner','thundy-analysis-status','thundy-scan-progress'];
        let css;
        const apply = style => {
            if (!css || !style) return;
            const selector = style.dataset.thundyTheme === 'analysis' ? '.card,.inline-toolbar' : '.thundy-surface';
            style.textContent = selector + '{' + css + '}';
        };
        document.__thundyMessageAppearance = apply;
        const port = browser.runtime.connect({name:'thundy-message-appearance'});
        port.onMessage.addListener(theme => {
            if (typeof theme?.css !== 'string') return;
            css = theme.css;
            for (const id of hosts) apply(document.getElementById(id)?.shadowRoot?.querySelector('style[data-thundy-theme]'));
        });
        port.onDisconnect.addListener(() => { delete document.__thundyMessageAppearance; });
    });
}

async function injectTimeOfClickProtection(tabId, filteredUrls, messageId = null) {
    const policy = typeof ThundySecurity !== 'undefined' && (await ThundySecurity.effective()).policy;
    const forced = policy?.enabled === true || Number.isInteger(policy?.autoOpenBelow);
    if (!timeOfClickProtection && !forced) return;
    const labels = { scoreLabel:msg('localScoreLink'), localIncomplete:msg('analysisLocalIncomplete'), localNone:msg('localScoreNoIndicators'), localIndicators:msg('localScoreIndicators'), simple:msg('analysisSimple'), expert:msg('analysisExpert'), approvalMissing:msg('securityApprovalMissing'), approvalExpired:msg('securityExpired'), explanation:msg('analysisScoreExplanation'), incomplete:msg('analysisSimpleIncomplete'), danger:msg('analysisSimpleDanger'), caution:msg('analysisSimpleCaution'), waiting: msg('linkChecking'), proceed: msg('linkProceed'), noDetection: msg('linkNoDetection'), cancel: msg('linkCancel'), title: msg('linkDialogTitle'), destination: msg('linkDestination'), details: msg('linkUrlDetails'), open: msg('linkOpenBrowser'), opening: msg('linkOpening'), failed: msg('linkOpenFailed'), limited: msg('linkCheckLimited'), score: msg('auditLocalScore'), unavailable: msg('auditUnavailable'), decisionScore:msg('auditDecisionScore'), handoffPending:msg('linkHandoffPending'), preflightTimeout:msg('linkPreflightTimeout'), auditFailed: msg('auditFailure'), origins: { live: msg('checkOrigin_live'), stored: msg('checkOrigin_stored'), none: msg('checkOrigin_none') }, outcomes: {incomplete:msg('analysisSimpleIncomplete'), rate_limited:msg('checkOutcome_rate_limited'), invalid_key:msg('checkOutcome_invalid_key'),success: msg('checkOutcome_success'), failed: msg('checkOutcome_failed'), disabled: msg('checkOutcome_disabled'), permission_denied: msg('checkOutcome_permission_denied'), missing_key: msg('checkOutcome_missing_key'), missing_reference: msg('checkOutcome_missing_reference'), not_requested: msg('checkOutcome_not_requested'), no_result: msg('checkOutcome_no_result')}, observed: msg('checkObserved'), attempted: msg('checkAttempted') };
    const theme = typeof ThundyTheme !== 'undefined' ? await ThundyTheme.snapshot() : null;
    labels.decisions = {allow:msg('protectionOpenAllowed'),warn:msg('protectionWarn'),
        approval:msg('protectionApproval'),block:msg('protectionBlocked')};
    labels.causes = {malicious:msg('protectionMalicious'),threshold:msg('protectionThreshold'),
        managedThreshold:msg('protectionManagedThreshold'),unknown:msg('analysisSimpleIncomplete'),
        incomplete:msg('analysisSimpleIncomplete'),context_changed:msg('linkContextChanged'),
        policy_invalid:msg('managedPolicyInvalid')};
    labels.requestApproval = msg('protectionRequestApproval');
    const translate = (keys,prefix='')=>Object.fromEntries(keys.map(key=>[key,msg(prefix+key)]));
    labels.risk = translate(['low','unknown','caution','high','critical'],'protectionSeverity_');
    labels.completion = {...translate(['pending','complete','unknown','failed'],'assessmentCompletion_'),incomplete:labels.incomplete};
    labels.findings = {malicious:msg('providerMalicious'),suspicious:msg('providerSuspicious'),
        no_detection:msg('providerNoDetection'),none:msg('providerNoDetection'),unknown:msg('providerUnknown')};
    labels.kinds = translate(['family','category','brand','signature'],'detectionKind_');
    labels.categories = translate(['fraudulent_shop','phishing_shop','malware','virus','trojan','ransomware','worm','spyware',
        'adware','backdoor','downloader','dropper','infostealer','rootkit','phishing','scam'],'detectionCategory_');
    labels.sections = translate(['identity','assessment','scanners','antivirus','reports','counts','signatures','mitre',
        'network','processes','extracted','certificates'],'hybridExpert_');
    labels.signals = translate(['verdict','scanner','threat_score','multiscan_result','threat_level','whitelist','overall',
        'urlscan','engines','brand','report'],'assessmentSignal_');
    Object.assign(labels,{scanSummary:msg('linkScanSummary'),scansPending:msg('linkScansPending'),noScans:msg('linkNoScanResults'),
        scanFailed:msg('scanState_failed'),scanSettingsUnavailable:msg('scanSettingsUnavailable'),
        scanSettings: { EXTERNAL_ANALYSIS_DISABLED:msg('scanGrantConsent'), TIER_REQUIRES_MAX:msg('scanOpenPrivacy'),
            HOST_PERMISSION_MISSING:msg('providerGrantAccess'), PROVIDER_DISABLED:msg('scanConfigureProvider'),
            PROVIDER_UNCONFIGURED:msg('scanConfigureProvider') },
        categoryMissing:msg('protectionCategoryUnavailable'),archive:msg('linkPreviousFinding'),report:msg('analysisOverviewOpenReport'),
        conflict:msg('assessmentConflict'),reference:msg('assessmentJob'),technical:msg('hybridReportTechnical'),truncated:msg('analysisTruncated'),
        signalTitle:msg('assessmentSignals'),retry:msg('auditRetryAfter'),scoreFormula:msg('riskScoreFormula'),scoreTotal:msg('riskScoreTotal'),
        noPoints:msg('riskScoreNoPoints'),automatic:Number.isInteger(policy?.autoOpenBelow)});
    await injectIntoMessageDisplay(tabId, function(labels, displayedId, theme, forced) {
        document.__thundyLinkMessageId = displayedId;
        document.__thundyAutomaticLinkOpening = labels.automatic;
        document.documentElement.dataset.thundyForcedProtection = forced ? 'true' : 'false';
        if (document.documentElement.dataset.thundyClickProtection) return;
        document.documentElement.dataset.thundyClickProtection = 'true';
        let busy = false;
        async function onClick(event) {
            const link = event.target.closest && event.target.closest('a[href]');
            if (!link || !/^https?:/i.test(link.href) || !((event.type === 'click' && event.button === 0) || (event.type === 'auxclick' && event.button === 1) || (event.type === 'contextmenu' && document.documentElement.dataset.thundyForcedProtection==='true'))) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            if (busy) return;
            busy = true;
            const messageId = document.__thundyLinkMessageId;
            const url = link.href;
            const interactionId = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
            let opening = false, awaitingHandoff = false, checking = false, chooseContextAction;
            const panel = document.createElement('div');
            panel.id = 'thundy-link-dialog';
            panel.setAttribute('role', 'alertdialog');
            panel.setAttribute('aria-modal', 'true');
            panel.setAttribute('aria-labelledby', 'thundy-link-title');
            panel.setAttribute('aria-describedby', 'thundy-link-result');
            panel.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:auto!important;height:auto!important;z-index:2147483647!important;background:rgba(15,23,42,.48)!important;display:flex!important;align-items:center!important;justify-content:center!important;padding:16px!important;box-sizing:border-box!important;';
            // Shadow DOM isolates the security UI from styles in the email.
            const root = panel.attachShadow({ mode: 'open' });
            const style = document.createElement('style');
            const themeStyle = document.createElement('style');
            themeStyle.dataset.thundyTheme = '';
            themeStyle.textContent = '.thundy-surface {' + (theme?.css || '') + '}';
            style.textContent = `
                * { box-sizing:border-box; }
                .dialog { width:520px;max-width:100%;max-height:calc(100vh - 32px);overflow:auto;background:var(--card-bg,#fff);color:var(--text-color,#17243a);border:1px solid var(--card-border,#cbd5e1);border-radius:16px;padding:24px;box-shadow:0 20px 70px #0004;font:14px/1.55 system-ui,sans-serif;text-align:left; }
                header { display:flex;align-items:center;gap:12px;margin-bottom:20px; }
                .brand { display:grid;place-items:center;width:44px;height:44px;border-radius:12px;background:var(--btn-primary-bg,#075985);color:var(--btn-primary-text,#fff);font-size:22px;font-weight:800; }
                strong { font-size:18px; } h2 { margin:0;font-size:13px;font-weight:400;color:var(--text-muted,#475569); }
                .label { color:var(--text-muted,#475569);font-size:12px;font-weight:600;margin:0 0 4px; }
                .destination { font-size:18px;font-weight:650;overflow-wrap:anywhere;margin:0 0 12px; }
                details { border:1px solid var(--card-border,#cbd5e1);border-radius:8px;padding:10px 12px;margin-bottom:18px; } summary { cursor:pointer; } code { display:block;font-size:12px;overflow-wrap:anywhere;white-space:pre-wrap;margin-top:10px;user-select:text; }
                .result { padding:14px;border-radius:10px;background:var(--accent-soft,#eff6ff);border-inline-start:4px solid var(--link-color,#0369a1);margin:0 0 12px; }
                .danger { background:var(--alert-error-bg,#fff1f2);border-color:var(--color-danger,#be123c);color:var(--color-danger,#881337); } .unknown { background:var(--warning-bg,#fff7ed);border-color:var(--color-warning,#92510d);color:var(--color-warning,#92510d); }
                .result[data-severity] { color:var(--text-color,#17243a);background:var(--card-bg,#fff);border-inline-start:var(--risk-width,4px) solid var(--risk-accent); }
                .risk { display:block;font-size:12px;margin-top:3px; }
                .review-announcement { position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;margin:0; }
                .compact { width:min(420px,100%);padding:10px 14px; }
                .compact :is(header,.label,.destination,.url-details,.review-body,.view-toggle) { display:none; }
                .compact .result,.compact .scan-summary,.compact footer { margin:0; }
                .compact .result { padding:6px 10px; }
                .compact footer { margin-top:4px; }
                [hidden] { display:none!important; }
                .scan-summary { margin:0 0 16px; overflow-wrap:anywhere; }
                .scan-summary h3 { font-size:14px;margin:0; }
                .scan-summary p,.scan-summary ul { margin:6px 0; }
                .scan-detail { margin-block:8px; overflow-wrap:anywhere; }
                .note { color:var(--text-muted,#475569);font-size:12px;margin:12px 0; } ul { padding-left:20px;overflow-wrap:anywhere; }
                .error { color:var(--color-danger,#be123c);background:var(--alert-error-bg,#fff1f2);padding:8px;margin:12px 0; } .error:empty { display:none; }
                footer { display:flex;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-top:20px; }
                button { font:600 14px/1.4 system-ui,sans-serif;border:1px solid var(--input-border,#94a3b8);border-radius:8px;padding:10px 16px;min-height:var(--control-size,44px);cursor:pointer;background:var(--card-bg,#fff);color:var(--text-color,#17243a);max-width:100%;overflow-wrap:anywhere; }
                .primary { background:var(--btn-primary-bg,#075985);color:var(--btn-primary-text,#fff); } .warning { background:var(--btn-danger-bg,#9f1239); }
                button:focus-visible,summary:focus-visible { outline:3px solid var(--link-color,#0369a1);outline-offset:3px; } button:disabled { opacity:.6;cursor:wait; }
                @media (forced-colors:active) {
                    .dialog,button { border-color:ButtonText; }
                    .result[data-severity] { border-color:CanvasText; }
                    button:focus,summary:focus { outline:3px solid CanvasText; outline-offset:3px; }
                }

            `;
            const card = document.createElement('section'); card.className = 'dialog thundy-surface'; card.tabIndex = -1;
            const header = document.createElement('header');
            const brand = document.createElement('span'); brand.className = 'brand'; brand.textContent = 'T'; brand.setAttribute('aria-hidden', 'true');
            const headings = document.createElement('div');
            const name = document.createElement('strong'); name.textContent = 'Thundy AV';
            const title = document.createElement('h2'); title.id = 'thundy-link-title'; title.textContent = labels.title;
            headings.append(name, title); header.append(brand, headings); card.appendChild(header);
            // ARIA references must stay in the same tree as their targets.
            panel.setAttribute('aria-label', 'Thundy AV · ' + labels.title);
            panel.removeAttribute('aria-labelledby'); panel.removeAttribute('aria-describedby');
            const label = document.createElement('p'); label.className = 'label'; label.textContent = labels.destination;
            const host = document.createElement('p'); host.className = 'destination'; host.textContent = new URL(url).hostname;
            const details = document.createElement('details'); details.className = 'url-details';
            const summary = document.createElement('summary'); summary.textContent = labels.details;
            const address = document.createElement('code'); address.textContent = url;
            details.append(summary, address);
            const decisionStatus = document.createElement('div');
            const announcement = document.createElement('p');
            announcement.className = 'review-announcement';
            announcement.setAttribute('role','status');
            announcement.setAttribute('aria-atomic','true');
            const text = document.createElement('p'); text.id = 'thundy-link-result'; text.className = 'result'; text.textContent = labels.waiting;
            const cause = document.createElement('p'); cause.className = 'decision-reason'; cause.hidden = true;
            decisionStatus.append(text,cause);
            const score = document.createElement('p');score.className='note local-score';score.textContent=labels.scoreLabel+': '+labels.unavailable;
            const note = document.createElement('p'); note.className = 'note'; note.textContent = labels.limited;
            const reasons = document.createElement('ul'); reasons.hidden = true;
            const error = document.createElement('p'); error.className = 'error'; error.setAttribute('role', 'alert');
            const footer = document.createElement('footer');
            const scanArea = document.createElement('div');
            const reviewBody = document.createElement('div'); reviewBody.className = 'review-body';
            const reviewDetails = document.createElement('div');
            reviewBody.append(score,reasons,reviewDetails,note,error);
            let progressTimer, finalReview = false;
            const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = labels.cancel;
            const close = (reason = 'cancel') => {
                if (!panel.isConnected || (opening && reason !== 'opened' && reason !== 'context_closed')) return;
                panel.remove(); busy = false; document.defaultView.clearTimeout(progressTimer);
                if (link.isConnected && document.__thundyLinkMessageId === messageId) link.focus();
                chooseContextAction?.(false);
                document.defaultView.removeEventListener('pagehide', onPageHide);
                if (checking && reason !== 'opened' && !awaitingHandoff) browser.runtime.sendMessage({ action: 'cancelLinkInteraction', interactionId, url, messageId, reason }).catch(() => {});
            };
            const onPageHide = () => close('context_closed');
            document.defaultView.addEventListener('pagehide', onPageHide);

            cancel.addEventListener('click', () => close('cancel')); footer.appendChild(cancel);
            const deferDialog = document.__thundyAutomaticLinkOpening && event.type !== 'contextmenu';
            if (deferDialog) panel.style.setProperty('display','none','important');
            const showDialog = () => {
                panel.setAttribute('role','alertdialog');
                panel.setAttribute('aria-modal','true');
                card.classList.remove('compact');
                panel.style.setProperty('inset','0','important');
                panel.style.setProperty('background','rgba(15,23,42,.48)','important');
                panel.style.setProperty('display','flex','important');
                if (!root.activeElement) cancel.focus();
            };
            const showCompact = () => {
                if (card.classList.contains('compact')) return;
                panel.setAttribute('role','region');
                panel.removeAttribute('aria-modal');
                panel.style.setProperty('inset','auto 0 0','important');
                panel.style.setProperty('background','transparent','important');
                panel.style.setProperty('display','flex','important');
                card.classList.add('compact');
                cancel.focus();
            };
            card.append(decisionStatus,label,host,details,scanArea,reviewBody,footer,announcement);
            root.append(themeStyle,style,card);
            document.body.appendChild(panel);
            // Refresh without delaying security UI if the background is unavailable.
            if (document.__thundyMessageAppearance) document.__thundyMessageAppearance(themeStyle);
            else if (theme) {
                Promise.resolve(browser.runtime.sendMessage({ action: 'getUiTheme' })).then(latest => {
                    if (panel.isConnected && latest && typeof latest.css === 'string') themeStyle.textContent = '.thundy-surface {' + latest.css + '}';
                }).catch(() => {});
            }
            root.addEventListener('keydown', event => {
                if (event.key === 'Escape') { event.preventDefault(); close('escape'); }
                if (event.key === 'Tab' && !card.classList.contains('compact')) {
                    const controls = Array.from(root.querySelectorAll('button:not(:disabled),summary')).filter(node=>node.getClientRects().length);
                    if (!controls.length) return;
                    const index = controls.indexOf(root.activeElement);
                    event.preventDefault();
                    const next = index < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (index + (event.shiftKey ? controls.length - 1 : 1)) % controls.length;
                    controls[next].focus();
                }
            });
            if (!deferDialog) cancel.focus();
            if (event.type === 'contextmenu') {
                text.textContent = labels.open;
                const openIntent = document.createElement('button');
                openIntent.type = 'button';
                openIntent.textContent = labels.open;
                const selected = new Promise(resolve => { chooseContextAction = resolve; });
                openIntent.addEventListener('click',() => chooseContextAction(true));
                footer.appendChild(openIntent);
                if (!await selected) return;
                chooseContextAction = null;
                openIntent.remove();
                if (!link.isConnected || link.href !== url) { close('destination_changed'); return; }
                text.textContent = labels.waiting;
                cancel.focus();
            }
            const request = {url,messageId,interactionId};
            let result, buttonLabel, mode, lastRendered, lastProgress, revision, forcedProtection, stopProceed = false;
            function announceReview(scanStatus) {
                const content = [text.textContent,cause.textContent,scanStatus].filter(Boolean).join(' · ');
                if (announcement.textContent !== content) announcement.textContent = content;
            }
            let expert = false;
            const html = (tag,value) => {
                const node = document.createElement(tag);
                node.textContent = value;
                return node;
            };
            const providerNames = {hybridanalysis:'Hybrid Analysis',urlscan:'urlscan.io'};
            const isMalicious = value => ['MALICIOUS','MALICIOUS_VISUAL'].includes(value?.status);
            const isDangerous = value => isMalicious(value) || value?.status === 'SUSPICIOUS';
            const localResult = value => value?.local || {score:value?.score,state:'unknown',reasons:[]};
            const scoreAvailable = local => Number.isFinite(local.score) && local.score >= 0 && local.score <= 100 && local.state !== 'failed';
            function currentContext() {
                if (!panel.isConnected) return false;
                if (!link.isConnected || link.href !== url || document.__thundyLinkMessageId !== messageId) {
                    close(document.__thundyLinkMessageId !== messageId ? 'context_closed' : 'destination_changed');
                    return false;
                }
                return true;
            }
            function showDecision(mode, rules) {
                const reason = rules?.reason;
                const malicious = isMalicious(result), dangerous = isDangerous(result);
                const noDetection = result?.status === 'CLEAN' && result.check?.outcome === 'success';
                const local = localResult(result), validScore = scoreAvailable(local);
                const uncertain = !noDetection || !validScore || local.state !== 'checked';
                const provider = result?.provider && result.provider !== 'none' ? result.provider : '';
                const providers = [...new Set([...(rules?.providers || []),...(malicious && provider ? [provider] : [])])];
                const threshold = rules?.managed ? labels.causes.managedThreshold : labels.causes.threshold;
                let why;
                if (reason === 'threshold') {
                    why = [threshold+(Number.isFinite(rules.threshold) ? ' · '+rules.threshold+' / 100' : ''),
                        Number.isFinite(rules.score) ? labels.decisionScore+' '+rules.score+' / 100' : ''].filter(Boolean).join(' · ');
                } else if (reason === 'malicious' || !reason && malicious) {
                    why = [labels.causes.malicious,...providers].join(' · ');
                } else {
                    why = labels.causes[reason] || (dangerous ? [labels.caution,provider].filter(Boolean).join(' · ') :
                        mode === 'allow' && noDetection ? [labels.noDetection,provider,labels.origins[result.check.origin]].filter(Boolean).join(' · ') :
                        uncertain ? labels.incomplete : validScore && local.score > 0 ? labels.localIndicators : labels.localNone);
                }
                text.className = 'result ' + (mode === 'block' || malicious ? 'danger' : mode !== 'allow' ? 'unknown' : '');
                text.textContent = labels.decisions[mode] || labels.decisions.warn;
                delete text.dataset.severity;
                text.style.removeProperty('--risk-accent');
                text.style.removeProperty('--risk-width');
                const risk = rules?.presentation || result?.presentation;
                if (Object.hasOwn(labels.risk,risk?.severity) && /^#[a-f0-9]{6}$/i.test(risk.color)) {
                    text.dataset.severity = risk.severity;
                    text.style.setProperty('--risk-accent',risk.color);
                    const caption = document.createElement('span');
                    caption.className = 'risk';
                    if ([4,6,9,12].includes(risk.width)) text.style.setProperty('--risk-width',risk.width+'px');
                    const symbol = html('span',['○','?','△','▲','!'].includes(risk.symbol) ? risk.symbol : '');
                    symbol.setAttribute('aria-hidden','true');
                    caption.append(symbol,' ',labels.risk[risk.severity]);
                    text.append(' ',caption);
                }
                cause.textContent = why;
                cause.hidden = !why;
            }
            const findings = (rows,kinds) => kinds.flatMap(kind=>{
                const values = [...new Set(rows.flatMap(row=>(row.detections || []).filter(entry=>entry.kind===kind)
                    .map(entry=>kind==='category' ? labels.categories[entry.value] || entry.value : entry.value)))];
                return values.length ? [labels.kinds[kind]+' · '+values.join(', ')] : [];
            });
            const conflict = scans => scans.some(scan=>scan.conflicts?.length) ||
                scans.some(scan=>['malicious','suspicious'].includes(scan.verdict)) && scans.some(scan=>scan.verdict === 'no_detection');
            const scanDate = value => Number.isFinite(value) ? new Date(value).toLocaleString() : labels.unavailable;
            function renderScans(value, waiting = false) {
                const scans = Array.isArray(value?.scans) ? value.scans : [];
                const overview = html('section','');
                overview.className = 'scan-summary';
                overview.append(html('h3',labels.scanSummary));
                const pending = value?.pending || waiting;
                const outcome = value?.check?.outcome;
                const failed = value?.status === 'ERROR' || ['failed','no_result','rate_limited','invalid_key'].includes(outcome);
                const state = pending ? labels.scansPending : failed ? labels.scanFailed : !scans.length ? labels.noScans : '';
                if (state) overview.append(html('p',state));
                if (conflict(scans)) overview.append(html('p',labels.conflict));
                const scanLine = scan => [providerNames[scan.provider],labels.findings[scan.verdict] || labels.findings.unknown,
                    scan.retained ? labels.archive : null,scan.check?.outcome && scan.check.outcome !== 'success' ?
                        labels.outcomes[scan.check.outcome] || labels.completion[scan.completion] : labels.completion[scan.completion]]
                    .filter(Boolean).join(' · ');
                const entries = html('ul','');
                const scanStatus = [];
                for (const scan of scans) {
                    const row = html('li',scanLine(scan));
                    const named = findings([scan],['category','brand','family']);
                    if (['malicious','suspicious'].includes(scan.verdict) && !findings([scan],['category']).length) named.unshift(labels.categoryMissing);
                    for (const entry of named) row.append(html('div',entry));
                    scanStatus.push([scanLine(scan),...named].join(' · '));
                    entries.append(row);
                }
                if (entries.childElementCount) overview.append(entries);
                for (const {code,provider} of value?.settingsActions || []) {
                    if (!Object.hasOwn(labels.scanSettings,code)) continue;
                    const privacy = code === 'EXTERNAL_ANALYSIS_DISABLED' || code === 'TIER_REQUIRES_MAX';
                    if (!privacy && !Object.hasOwn(providerNames,provider)) continue;
                    const caption = [labels.scanSettings[code], !privacy && providerNames[provider]].filter(Boolean).join(' · ');
                    const button = html('button',caption);
                    button.type = 'button';
                    button.dataset.reviewFocus = 'scan-settings:' + (privacy ? 'privacy' : provider);
                    button.addEventListener('click',async () => {
                        const reply = await browser.runtime.sendMessage({action:'openScanSettings',
                            section:privacy ? 'privacy' : 'providers', ...(privacy ? {} : {provider})}).catch(() => null);
                        if (!reply?.success && currentContext()) error.textContent = labels.scanSettingsUnavailable;
                    });
                    overview.append(button);
                }
                scanArea.replaceChildren(overview);
                announceReview([state,...scanStatus].filter(Boolean).join(' · '));
                if (waiting) return;
                for (const scan of scans) {
                    const section = html('details','');
                    section.className = 'scan-detail';
                    section.dataset.expert = 'true';
                    section.hidden = !expert;
                    section.append(keyedSummary(scan.provider,scanLine(scan)));
                    if (scan.job || scan.reference) section.append(html('p',labels.reference+' · '+(scan.job || scan.reference)));
                    if (scan.job && scan.reference && scan.job !== scan.reference) section.append(html('p',labels.report+' · '+scan.reference));
                    const provenance = scan.source === 'archive' ? labels.archive : labels.origins[scan.source];
                    if (provenance) section.append(html('p',provenance+' · '+labels.observed+' · '+scanDate(scan.observedAt)));
                    if (Number.isFinite(scan.check?.attemptedAt)) section.append(html('p',labels.attempted+' · '+scanDate(scan.check.attemptedAt)));
                    const diagnostics = [Number.isInteger(scan.check?.httpStatus) ? 'HTTP '+scan.check.httpStatus : '',
                        scan.check?.errorCode,Number.isFinite(scan.check?.retryAfter) ? labels.retry+' · '+scan.check.retryAfter+' s' : ''].filter(Boolean);
                    if (diagnostics.length) section.append(html('p',diagnostics.join(' · ')));
                    for (const item of findings([scan],['category','brand','family','signature'])) section.append(html('p',item));
                    if (scan.conflicts?.length) section.append(html('p',labels.conflict));
                    if (scan.signals?.length) {
                        const group = html('details','');
                        group.append(keyedSummary(scan.provider+':signals',labels.signalTitle));
                        for (const item of scan.signals) group.append(html('p',[labels.signals[item.code] || item.code,
                            labels.findings[item.verdict],item.total != null ? item.value+' / '+item.total : item.value].filter(v=>v!=null).join(' · ')));
                        section.append(group);
                    }
                    for (const item of scan.details?.sections || []) {
                        const group = html('details','');
                        group.append(keyedSummary(scan.provider+':'+item.id,labels.sections[item.id] || labels.technical));
                        for (const row of item.rows) group.append(html('p',row.map(field=>field.key+' · '+field.value).join(' | ')));
                        section.append(group);
                    }
                    if (scan.details?.truncated) section.append(html('p',labels.truncated));
                    if (scan.report) {
                        const button = html('button',labels.report); button.type = 'button';
                        button.dataset.reviewFocus = scan.provider+':report';
                        button.addEventListener('click',async()=>{
                            const reply = await browser.runtime.sendMessage({action:'openAuditedScanReport',...request,provider:scan.provider}).catch(()=>null);
                            if (!reply?.success && currentContext()) error.textContent = labels.failed;
                        });
                        section.append(button);
                    }
                    scanArea.append(section);
                }
            }
            function keyedSummary(key,value) {
                const summary = html('summary',value);
                summary.dataset.reviewFocus = key;
                return summary;
            }
            function renderResult(value) {
                const fingerprint = JSON.stringify(value);
                if (fingerprint === lastRendered) return;
                lastRendered = fingerprint;
                result = value;
                const local = localResult(result), validScore = scoreAvailable(local);
                const dangerous = isDangerous(result);
                const protection = forcedProtection || result?.protection;
                const clean = result?.status === 'CLEAN' && result.check?.outcome === 'success';
                const uncertain = !clean || !validScore || local.state !== 'checked';
                mode = protection?.mode || (protection?.required ? 'approval' : dangerous || uncertain || local.score >= 25 ? 'warn' : 'allow');
                const open = new Set([...root.querySelectorAll('details[open] > summary[data-review-focus]')].map(node=>node.dataset.reviewFocus));
                const focus = root.activeElement?.dataset.reviewFocus;
                const proceedFocused = root.activeElement === proceed;
                showDecision(mode,protection);
                renderScans(result);
                reasons.replaceChildren();
                reasons.hidden = true;
                reviewDetails.replaceChildren();
                score.textContent=labels.scoreLabel+': '+(validScore?local.score+' / 100':labels.unavailable);
                if(validScore&&local.state==='incomplete'){const limited=document.createElement('p');limited.className='note';limited.textContent=labels.localIncomplete;reviewDetails.append(limited);}
                const displayedReasons=[...(Array.isArray(local.reasons)?local.reasons.map(text=>({text,source:'local'})):[]),...[...new Set([...(local.providerReasons||[]),...(Array.isArray(result?.reasons)?result.reasons:[])])].map(text=>({text,source:'provider'}))];
                if (displayedReasons.length) {
                    for (const [index,reason] of displayedReasons.entries()) { const item = document.createElement('li'); item.textContent = String(reason.text);item.dataset.source=reason.source; if(index>=3){item.dataset.expert='true';item.hidden=!expert;} reasons.appendChild(item); }
                    reasons.hidden = !reasons.childElementCount;
                }
                if (result && (result.errorDetails || result.check?.error)) {
                    const errItem = document.createElement('li');
                    errItem.dataset.expert='true';errItem.hidden=!expert;
                    errItem.textContent = String(result.errorDetails || result.check.error);
                    reasons.appendChild(errItem);
                    reasons.hidden = false;
                }
                if (Number.isFinite(local.decisionScore)) {
                    const decision=document.createElement('p');decision.className='note';decision.dataset.expert='true';decision.hidden=!expert;
                    decision.textContent=labels.decisionScore+' · '+local.decisionScore+' / 100';
                    reviewDetails.append(decision);
                }
                if (validScore && Number.isFinite(local.localRawScore)) {
                    const breakdown = document.createElement('details');
                    breakdown.dataset.expert = 'true';
                    breakdown.hidden = !expert;
                    breakdown.append(keyedSummary('local-score',labels.scoreLabel),html('p',labels.scoreFormula));
                    const points = document.createElement('ol');
                    let subtotal = 0;
                    for (const entry of local.localContributions || []) {
                        if (!Number.isSafeInteger(entry.points) || typeof entry.label !== 'string') continue;
                        const next = subtotal + entry.points;
                        points.append(html('li',entry.label+' · '+subtotal+' + '+entry.points+' = '+next));
                        subtotal = next;
                    }
                    breakdown.append(points.childElementCount ? points : html('p',labels.noPoints),
                        html('p',labels.scoreTotal+' · min('+local.localRawScore+', 100) = '+local.score));
                    reviewDetails.append(breakdown);
                }
                if(result?.check?.outcome && result.check.outcome!=='success') {
                    const pending=document.createElement('p');pending.className='note';
                    pending.textContent=labels.outcomes[result.check.outcome]||labels.incomplete;
                    reviewDetails.append(pending);
                }
                if (result?.check) {
                    const provenance = document.createElement('p'); provenance.className = 'note';provenance.dataset.expert='true';provenance.hidden=!expert;
                    const date = value => value == null ? labels.unavailable : new Date(value).toLocaleString();
                    provenance.textContent = (labels.origins[result.check.origin] || labels.unavailable) + ' · ' + (labels.outcomes[result.check.outcome] || labels.unavailable) + ' · ' + labels.attempted + ': ' + date(result.check.attemptedAt) + ' · ' + labels.observed + ': ' + date(result.check.observedAt);
                    reviewDetails.append(provenance);
                }
                if (result?.auditSaved === false) {
                    const warning = html('p',labels.auditFailed); warning.className = 'error'; reviewDetails.append(warning);
                }
                const explanation = html('p',labels.explanation);
                explanation.dataset.expert = 'true'; explanation.hidden = !expert;
                reviewDetails.append(explanation);
                buttonLabel = mode === 'approval' ? labels.requestApproval : mode === 'allow' ? labels.open : labels.proceed;
                proceed.classList.toggle('warning',dangerous);
                if (!opening) proceed.textContent = buttonLabel;
                proceed.hidden = mode === 'block' || awaitingHandoff || stopProceed;
                if (proceed.hidden) proceed.remove();
                else if (!proceed.isConnected) footer.append(proceed);
                const controls = [...root.querySelectorAll('[data-review-focus]')];
                for (const control of controls) if (open.has(control.dataset.reviewFocus)) control.parentElement.open = true;
                if (focus) (controls.find(control=>control.dataset.reviewFocus === focus) || view).focus();
                if (proceedFocused && proceed.hidden) cancel.focus();
                view.hidden = false;
            }
            const view = html('button',labels.expert);
            view.type = 'button'; view.className = 'view-toggle'; view.hidden = true;
            view.setAttribute('aria-expanded','false');
            view.addEventListener('click',()=>{
                expert = !expert; view.textContent = expert ? labels.simple : labels.expert;
                view.setAttribute('aria-expanded',String(expert));
                for (const node of root.querySelectorAll('[data-expert]')) node.hidden = !expert;
            });
            card.append(view);
            const proceed = html('button',labels.open);
            proceed.type = 'button'; proceed.className = 'primary'; proceed.hidden = true;
            proceed.addEventListener('click', async () => {
                if (opening || proceed.hidden || !currentContext()) return;
                opening = true; cancel.disabled = true; proceed.disabled = true; proceed.setAttribute('aria-busy', 'true'); proceed.textContent = labels.opening; error.textContent = '';
                // Disabled buttons can lose focus before the asynchronous handoff finishes.
                card.focus();
                // Keep the dialog on failure, so the user can retry or cancel.
                try {
                    let opened = await browser.runtime.sendMessage({ action: 'openCheckedLink', url, messageId, interactionId });
                    if (opened?.code === 'APPROVAL_REQUIRED') {
                        opened = await browser.runtime.sendMessage({action:'startLinkApproval',url,messageId,interactionId});
                        if (opened?.success) {
                            opening=false;cancel.disabled=false;proceed.disabled=false;
                            proceed.removeAttribute('aria-busy');proceed.textContent=buttonLabel;return;
                        }
                    }
                    if (opened?.code === 'APPROVAL_NOT_CONFIGURED') {
                        error.textContent=labels.approvalMissing;opening=false;cancel.disabled=false;stopProceed=true;proceed.hidden=true;cancel.focus();return;
                    }
                    if (['LINK_POLICY_BLOCKED','POLICY_INVALID'].includes(opened?.code)) {
                        forcedProtection = opened.protection || {mode:'block',reason:opened.code==='POLICY_INVALID'?'policy_invalid':'context_changed'};
                        showDecision('block',forcedProtection);
                        announceReview();
                        opening=false;cancel.disabled=false;stopProceed=true;proceed.hidden=true;cancel.focus();return;
                    }
                    if (opened?.code === 'LINK_HANDOFF_PENDING') {
                        error.textContent=labels.handoffPending;opening=false;awaitingHandoff=true;cancel.disabled=false;
                        proceed.hidden=true;cancel.focus();return;
                    }
                    if (['LINK_PREFLIGHT_TIMEOUT','LINK_CONTEXT_CHANGED','MESSAGE_CONTEXT_CHANGED','APPROVAL_CHANGED','LINK_CHECK_REQUIRED'].includes(opened?.code)) {
                        error.textContent=opened.code==='LINK_PREFLIGHT_TIMEOUT'?labels.preflightTimeout:labels.approvalExpired;
                        opening=false;cancel.disabled=false;stopProceed=true;
                        proceed.hidden=true;cancel.focus();return;
                    }
                    if (opened && opened.success) { close('opened'); return; }
                } catch (e) { /* show the localized error below */ }
                opening = false; cancel.disabled = false; proceed.disabled = false; proceed.removeAttribute('aria-busy'); proceed.textContent = buttonLabel; error.textContent = labels.failed;
                if (!root.activeElement || root.activeElement === card) proceed.focus();
            });
            async function refreshReview() {
                if (!currentContext()) return;
                const wasFinal = finalReview;
                const state = await browser.runtime.sendMessage({action:'getLinkInteractionStatus',...request,revision}).catch(()=>null);
                if (!currentContext()) return;
                if (state?.contextChanged) { close('context_closed'); return; }
                if (!opening && wasFinal === finalReview && state?.success) {
                    if (finalReview && state.revision !== undefined) revision = state.revision;
                    if (finalReview && state.review) renderResult(state.review);
                    else if (state.progress && lastProgress !== state.progress.version) {
                        lastProgress = state.progress.version;
                        if (deferDialog && state.progress.pending) showCompact();
                        renderScans(state.progress,true);
                    }
                }
                if (wasFinal === finalReview && (!finalReview || state?.success || opening)) {
                    progressTimer = document.defaultView.setTimeout(refreshReview,finalReview ? 2500 : 500);
                }
            }
            checking = true;
            progressTimer = document.defaultView.setTimeout(refreshReview,250);
            let checked;
            try { checked = await browser.runtime.sendMessage({action:'checkLinkState',...request,userAction:true}); }
            catch (_) { checked = {status:'ERROR'}; }
            if (!currentContext()) return;
            finalReview = true;
            document.defaultView.clearTimeout(progressTimer);
            if (deferDialog && checked?.autoOpen) {
                opening = true; cancel.disabled = true;
                const automatic = await browser.runtime.sendMessage({action:'openCheckedLink',...request,automatic:true}).catch(()=>null);
                if (automatic?.success) { close('opened'); return; }
                opening = false; cancel.disabled = false;
                if (!currentContext()) return;
                if (automatic?.code === 'LINK_HANDOFF_PENDING') {
                    awaitingHandoff = true;
                    error.textContent = labels.handoffPending;
                }
                forcedProtection = automatic?.protection;
                const latest = await browser.runtime.sendMessage({action:'getLinkInteractionStatus',...request}).catch(()=>null);
                if (!currentContext()) return;
                if (latest?.review) checked = {...latest.review,revision:latest.revision};
            }
            revision = checked?.revision;
            if (deferDialog) showDialog();
            renderResult(checked);
            if (Array.isArray(checked?.scans)) progressTimer = document.defaultView.setTimeout(refreshReview,2500);
        }
        document.addEventListener('click', onClick, true);
        document.addEventListener('auxclick', onClick, true);
        document.addEventListener('contextmenu', onClick, true);
        document.addEventListener('dragstart',event=>{if(document.documentElement.dataset.thundyForcedProtection==='true' && event.target.closest?.('a[href]'))event.preventDefault();},true);
    }, [labels, messageId, theme, forced]);
    await bindMessageAppearance(tabId);
}

function projectInlineThreatReasons(threat, providerIds, limit = Infinity) {
    const archived = new Set(threat.archivedAttachmentReasons || []);
    const reasons = (threat.heuristicReasons || (threat.providerReasons?.length ? [] : threat.reasons) || []).slice(0, limit);
    const archivedAttachmentReasons = [];
    let hiddenVerdict;
    for (const [index, reason] of (threat.providerReasons || []).entries()) {
        const source = threat.providerReasonSources?.[index];
        if (providerIds.includes(source?.provider)) {
            if (reasons.length < limit) reasons.push(reason);
            if (archived.has(reason) && archivedAttachmentReasons.length < limit) archivedAttachmentReasons.push(reason);
        } else if (hiddenVerdict !== 'malicious') {
            hiddenVerdict = source?.verdict === 'malicious' ? 'malicious' : 'suspicious';
        }
    }
    return {reasons, archivedAttachmentReasons, hiddenVerdict};
}

async function injectThreatBanner(tabId, threat) {
    {
        const theme = typeof ThundyTheme !== 'undefined' ? await ThundyTheme.snapshot() : null;
        const providerIds = getInlineProviderIds();
        const {reasons, hiddenVerdict} = projectInlineThreatReasons(threat, providerIds);
        if (hiddenVerdict) reasons.unshift(hiddenVerdict === 'malicious'
            ? msg('analysisVerdict_malicious') : msg('analysisVerdict_suspicious'));
        await injectIntoMessageDisplay(tabId, function(score, reasons, authStatus, localized, theme, assessment, providerConfig) {
                if (assessment) {
                    const currentMessage=document.documentElement.dataset.thundyAnalysisMessage;
                    if(currentMessage && currentMessage!==String(assessment.messageId))return;
                    const previous=document.__thundyLocalAssessment;
                    const retired=previous?.retired || [];
                    if(retired.includes(assessment.runtimeId))return;
                    if (previous?.messageId === assessment.messageId && previous.runtimeId === assessment.runtimeId &&
                        (previous.revision > assessment.revision || previous.revision === assessment.revision && previous.providerConfig === providerConfig)) return;
                    if(previous && previous.runtimeId!==assessment.runtimeId)retired.push(previous.runtimeId);
                    document.__thundyLocalAssessment={...assessment,retired,providerConfig};
                }
                document.getElementById('thundy-threat-banner')?.remove();
                document.getElementById('thundy-auth-badge')?.remove();
                const t = (key, fallback, subs) => {
                    try {
                        return localized[key] || browser.i18n.getMessage(key, subs) || fallback;
                    } catch (e) {
                        return fallback;
                    }
                };
                if (score >= 50 || authStatus === 'pass') {
                    const host = document.createElement('div');
                    host.id = score >= 50 ? 'thundy-threat-banner' : 'thundy-auth-badge';
                    host.style.cssText = 'all:initial!important;display:block!important;';
                    const root = host.attachShadow({mode:'open'});
                    const palette = document.createElement('style');
                    palette.dataset.thundyTheme = '';
                    palette.textContent = '.thundy-surface {' + (theme?.css || '') + '}';
                    root.append(palette);
                    const progress = document.getElementById('thundy-scan-progress');
                    if (progress?.parentElement === document.body) progress.after(host);
                    else document.body.prepend(host);
                    document.__thundyMessageAppearance?.(palette);
                }
                if (score >= 50) {
                    // Sichere DOM-Manipulation ohne innerHTML
                    const banner = document.createElement('div');
                    banner.className = 'thundy-surface';
                    banner.style.cssText = 'background:var(--alert-error-bg,#fff1f2);border:1px solid var(--color-danger,#be123c);border-left:4px solid var(--color-danger,#be123c);color:var(--color-danger,#881337);padding:16px;margin:12px;border-radius:12px;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere;';

                    const title = document.createElement('div');
                    title.textContent = '⚠ ' + t('bannerThreatTitle', 'Thundy AV warning') +
                        ' (' + t('bannerThreatScore', 'Risk score: $SCORE$ of 100', [String(score)]) + ')';
                    title.style.fontSize = '16px';
                    title.style.marginBottom = '5px';
                    banner.appendChild(title);

                    const reasonList = document.createElement('ul');
                    reasonList.style.margin = '0';
                    reasonList.style.paddingLeft = '20px';
                    reasonList.style.fontSize = '14px';

                    for (const reason of reasons) {
                        const li = document.createElement('li');
                        li.textContent = reason;
                        reasonList.appendChild(li);
                    }
                    banner.appendChild(reasonList);

                    document.getElementById('thundy-threat-banner').shadowRoot.append(banner);
                } else if (authStatus === 'pass') {
                    const badge = document.createElement('div');
                    badge.className = 'thundy-surface';
                    badge.style.display = 'inline-block';
                    badge.style.backgroundColor = 'var(--success-bg,#e6ffe6)';
                    badge.style.border = '1px solid var(--color-success,#008000)';
                    badge.style.color = 'var(--color-success,#008000)';
                    badge.style.padding = '5px 10px';
                    badge.style.margin = '10px';
                    badge.style.borderRadius = '20px';
                    badge.style.fontWeight = 'bold';
                    badge.style.fontFamily = 'Arial, sans-serif';
                    badge.style.fontSize = '12px';
                    badge.style.zIndex = '9999';
                    badge.textContent = '🟢 🛡️ ' + t('bannerAuthPass', 'Trusted server reports SPF/DKIM/DMARC passed');

                    document.getElementById('thundy-auth-badge').shadowRoot.append(badge);
                }
        }, [threat.score, reasons, threat.authStatus, Object.fromEntries(Object.keys(I18N_FALLBACKS).map(key => [key, msg(key, key === 'bannerThreatScore' ? [String(threat.score)] : [])])), theme, threat.assessment || null, providerIds.join(',')]);
        await bindMessageAppearance(tabId);
    }
}

async function injectOptInBanner(tabId, messageId, senderEmail, consentGiven) {
  const theme = typeof ThundyTheme !== 'undefined' ? await ThundyTheme.snapshot() : null;
  await injectIntoMessageDisplay(tabId, function(messageId, senderEmail, consentGiven, localized, theme) {
        const t = (key, fallback, subs) => {
          try {
            return localized[key] || browser.i18n.getMessage(key, subs) || fallback;
          } catch (e) {
            return fallback;
          }
        };

        const existing = document.getElementById('thundy-optin-banner');
        if (existing) return;

        const host = document.createElement('div');
        host.id = 'thundy-optin-banner';
        host.style.cssText = 'all:initial!important;display:block!important;';
        const root = host.attachShadow({mode:'open'});
        const palette = document.createElement('style');
        palette.dataset.thundyTheme = '';
        palette.textContent = '.thundy-surface {' + (theme?.css || '') + '}';
        const focus = document.createElement('style');
        focus.textContent = 'button:focus-visible {outline:3px solid var(--link-color,#0369a1);outline-offset:3px} @media (forced-colors:active) {button:focus-visible {outline-color:Highlight}}';
        const banner = document.createElement('div');
        banner.className = 'thundy-surface';
        banner.style.cssText = 'background:var(--card-bg,#f0f7ff);border:1px solid var(--card-border,#bfd6ee);border-left:4px solid var(--link-color,#075985);color:var(--text-color,#17243a);padding:16px;margin:12px;border-radius:12px;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere;';

        const text = document.createElement('p');
        text.style.cssText = 'margin:0 0 12px;font-weight:600;';
        text.textContent = t('bannerTitleOptIn', 'Thundy AV: real-time scanning is not enabled for this message.');
        banner.appendChild(text);

        const createButton = (label, persist) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.textContent = label;
          btn.style.cssText = 'margin:0 8px 8px 0;padding:9px 13px;border:1px solid var(--input-border,#627891);border-radius:8px;background:var(--btn-primary-bg,#075985);color:var(--btn-primary-text,#fff);font:600 13px/1.4 system-ui,sans-serif;cursor:pointer;';
          btn.addEventListener('click', async () => {
            const buttons = banner.querySelectorAll('button');
            buttons.forEach(b => { b.disabled = true; b.setAttribute('aria-busy', 'true'); });
            btn.textContent = t('bannerScanRunning', 'Scanning…');
            try {
              const resp = await browser.runtime.sendMessage({
                action: 'requestScan',
                messageId: messageId,
                senderEmail: senderEmail,
                persist: persist
              });
              if (resp && resp.success) {
                btn.textContent = t('bannerScanDone', 'Scan finished');
                btn.removeAttribute('aria-busy');
                buttons.forEach(b => { b.disabled = false; });
                if (persist) {
                  setNote(t('bannerSenderOptIn', 'This sender is now scanned automatically.'));
                }
              } else if (resp && resp.error === 'permission_denied') {
                btn.textContent = t('bannerPermissionDenied', 'Required host permission was denied');
                // A request triggered from the banner travels over
                // runtime.sendMessage, so it has no user gesture in the context
                // that calls permissions.request; if it is rejected, the options
                // page is the reliable path (P2-23).
                setNote(t('bannerPermissionDeniedHint', 'The host permission for the analysis service is missing. Please grant it in the add-on options.'));
                addOptionsButton();
                buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
              } else if (resp && (resp.error === 'HOST_PERMISSION_MISSING' || resp.code === 'HOST_PERMISSION_MISSING')) {
                btn.textContent = t('bannerScanFailed', 'Scan failed');
                setNote(t('bannerPermissionDeniedHint', 'The host permission for the analysis service is missing. Please grant it in the add-on options.'));
                addOptionsButton();
                buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
              } else if (resp && (resp.error === 'TIER_BLOCKS_UPLOAD' || resp.code === 'TIER_BLOCKS_UPLOAD' ||
                                  resp.error === 'TIER_REQUIRES_MAX' || resp.code === 'TIER_REQUIRES_MAX')) {
                btn.textContent = t('bannerScanFailed', 'Scan failed');
                setNote(t('bannerTierBlocked', 'This action is not allowed by the current privacy tier. See the add-on options.'));
                addOptionsButton();
                buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
              } else if (resp && (resp.error === 'EXTERNAL_ANALYSIS_DISABLED' || resp.code === 'EXTERNAL_ANALYSIS_DISABLED')) {
                setNote(t('bannerConsentMissing', 'New external requests are disabled. Previously stored reports may still be shown.'));
                addOptionsButton();
                buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); btn.textContent = label; });
              } else {
                btn.textContent = t('bannerScanFailed', 'Scan failed');
                buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
              }
            } catch (e) {
              btn.textContent = t('bannerScanFailed', 'Scan failed');
              buttons.forEach(b => { b.disabled = false; b.removeAttribute('aria-busy'); });
            }
          });
          banner.appendChild(btn);
        };

        const note = document.createElement('div');
        note.id = 'thundy-optin-note';
        note.style.fontSize = '12px';
        note.style.marginTop = '8px';
        note.style.color = 'var(--text-muted,#334155)';
        note.textContent = t('bannerNoteOptIn', 'Scanning transmits data to external analysis services, but only if you enabled it in the add-on settings and only after you gave your consent. See the add-on options.');
        if (!consentGiven) {
          note.textContent = t('bannerConsentMissing', 'New external requests are disabled. Previously stored reports may still be shown.');
        }

        function setNote(value) {
          note.textContent = value;
        }

        function addOptionsButton() {
          if (banner.querySelector('#thundy-open-options')) return;
          const optionsButton = document.createElement('button');
          optionsButton.id = 'thundy-open-options';
          optionsButton.type = 'button';
          optionsButton.textContent = t('bannerOpenOptions', 'Open options');
          optionsButton.style.marginLeft = '10px';
          optionsButton.setAttribute('aria-describedby', 'thundy-optin-note');
          optionsButton.addEventListener('click', () => browser.runtime.openOptionsPage());
          note.appendChild(optionsButton);
        }

        createButton(t('bannerScanOnce', 'Scan this message once'), false);
        createButton(t('bannerScanSender', 'Always scan this sender'), true);

        banner.appendChild(note);

        if (!consentGiven) {
          addOptionsButton();
        }

        root.append(palette,focus,banner);
        const progress = document.getElementById('thundy-scan-progress');
        if (progress?.parentElement === document.body) progress.after(host);
        else document.body.prepend(host);
        document.__thundyMessageAppearance?.(palette);
  }, [messageId, senderEmail, consentGiven === true, Object.fromEntries(Object.keys(I18N_FALLBACKS).map(key => [key, msg(key)])), theme]);
  await bindMessageAppearance(tabId);
}
