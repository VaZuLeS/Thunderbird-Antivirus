/* The review/export UI does not navigate to logged URLs or contact providers. */
const AuditExport = (() => {
    const fields = ['id', 'clickedAt', 'decidedAt', 'outcome', 'url', 'score', 'scoreSource', 'scoreAtDecision', 'verdict', 'verdictAtDecision', 'providerAtDecision', 'provider', 'messageId', 'cancelReason', 'openAttempts', 'extensionVersion', 'scoredAt', 'checkedAt', 'reasons', 'providerReasons', 'reasonDetails', 'reasonsAtDecision', 'reasonDetailsAtDecision', 'providerReasonsAtDecision', 'check', 'checkAtDecision', 'errorCode', 'errorDetails', 'retryAfter', 'automaticOpen'];
    function csvCell(value) {
        let text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
        // Spreadsheet formula injection includes leading spaces/control characters.
        if (/^[\s\u0000-\u001f]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
        return '"' + text.replaceAll('"', '""') + '"';
    }
    function csv(records) {
        // ⚡ Bolt Optimization: Use direct equality checks instead of inline array instantiation to eliminate recurrent allocation overhead in large data mapping
        return '\ufeff' + fields.join(',') + '\r\n' + records.map(record => fields.map(field => {
            const val = record[field] !== undefined ? record[field] : (record.check && record.check[field] !== undefined ? record.check[field] : null);
            return csvCell((field === 'clickedAt' || field === 'decidedAt' || field === 'scoredAt' || field === 'checkedAt') && val != null ? new Date(val).toISOString() : val);
        }).join(',')).join('\r\n');
    }
    async function json(records, metadata, cryptoApi = crypto) {
        const payload = { schemaVersion: 1, exportedAt: new Date().toISOString(), ...metadata, records };
        const bytes = new TextEncoder().encode(JSON.stringify(payload));
        const digest = await cryptoApi.subtle.digest('SHA-256', bytes);
        const sha256 = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
        return JSON.stringify({ payload, sha256 }, null, 2);
    }
    function redacted(records) {
        const time = value => Number.isFinite(value) && value >= 0 && value <= 8640000000000000 ? value : null;
        const score = value => Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
        const allowed = (value, list) => list.includes(value) ? value : null;
        return records.map(record => ({
            clickedAt:time(record.clickedAt), decidedAt:time(record.decidedAt),
            outcome:allowed(record.outcome,['OPENED','ABORTED','OPEN_ERROR','PENDING']),
            heuristicScoreAtDecision:score(record.heuristicScoreAtDecision), scoreAtDecision:score(record.scoreAtDecision),
            verdictAtDecision:allowed(record.verdictAtDecision,['UNKNOWN','CLEAN','SUSPICIOUS','MALICIOUS','MALICIOUS_VISUAL']),
            providerAtDecision:allowed(record.providerAtDecision,['none','urlscan.io','Hybrid Analysis']),
            checkOutcome:allowed(record.check?.outcome,['success','incomplete','failed','disabled','permission_denied','missing_key',
                'missing_reference','not_requested','no_result','rate_limited','invalid_key','not_found']),
            errorCode:allowed(record.check?.errorCode ?? record.errorCode,['rate_limited','invalid_key','fetch_failed','invalid_response',
                'invalid_request','resource_mismatch','result_gone','timeout','LINK_CHECK_TIMEOUT']),
            observedAt:time(record.check?.observedAt), attemptedAt:time(record.check?.attemptedAt),
            httpStatus:Number.isInteger(record.check?.httpStatus) && record.check.httpStatus >= 100 && record.check.httpStatus <= 599
                ? record.check.httpStatus : null
        }));
    }
    const policyBlocked = record => Number.isFinite(record.blockedAt) && !!record.blockReason &&
        !record.approvalDecision && ['PENDING','ABORTED'].includes(record.outcome);
    const outcome = record => policyBlocked(record) ? 'BLOCKED' : record.outcome;
    function dateRange(options = {}) {
        const date = (value, end) => typeof value === 'string' && /^\d{4,6}-\d{2}-\d{2}$/.test(value)
            ? new Date(value + 'T' + (end ? '23:59:59.999' : '00:00:00')).getTime() : NaN;
        const from = date(options.from,false), to = date(options.to,true);
        return {from:Number.isFinite(from) ? from : -Infinity,to:Number.isFinite(to) ? to : Infinity};
    }
    function matcher(options = {}) {
        const query = typeof options.query === 'string' ? options.query.slice(0,2048).toLowerCase() : '';
        const {from,to} = dateRange(options);
        return record => {
            const score = record.scoreAtDecision ?? record.score;
            return (!options.outcome || outcome(record) === options.outcome) &&
                (!query || String(record.url || '').toLowerCase().includes(query) || String(record.id || '').toLowerCase().includes(query)) &&
                (options.minScore === '' || options.minScore == null || (Number.isFinite(score) && score >= Number(options.minScore))) &&
                record.clickedAt >= from && record.clickedAt <= to;
        };
    }
    const filter = (records, options) => records.filter(matcher(options));
    const riskyOpened = record => record.outcome === 'OPENED' && ((Number.isFinite(record.scoreAtDecision) && record.scoreAtDecision >= 50) || /MALICIOUS|SUSPICIOUS/.test(record.verdictAtDecision || ''));
    return { csv, json, redacted, filter, matcher, dateRange, outcome, riskyOpened };
})();

if (typeof document !== 'undefined') document.addEventListener('DOMContentLoaded', async () => {
    if (!document.getElementById('auditRows')) return;
    if (ThundyI18n.ready) await ThundyI18n.ready;
    const t = key => ThundyI18n.get(key);
    const $ = id => document.getElementById(id);
    let records = [], snapshot = null, summary = null, matched = null, page = 0, refreshGeneration = 0, fullFormat = null;
    let cursors = [null], searchTimer, loading = false;
    const queries = {};
    function cancelQuery(kind) {
        const requestId = queries[kind];
        delete queries[kind];
        if (requestId) void browser.runtime.sendMessage({action:'cancelLinkAuditQuery',requestId}).catch(()=>{});
    }
    async function query(kind, action, options) {
        cancelQuery(kind);
        const requestId = Date.now().toString(36) + '_' + Math.random().toString(36).slice(2);
        queries[kind] = requestId;
        try {
            const data = await browser.runtime.sendMessage({action,requestId,...options});
            return queries[kind] === requestId ? data : null;
        } finally {
            if (queries[kind] === requestId) delete queries[kind];
        }
    }
    const pageSize = 50;
    const decisionKeys = { OPENED: 'auditOpened', BLOCKED: 'auditPolicyBlocked', ABORTED: 'auditAborted', OPEN_ERROR: 'auditOpenError', PENDING: 'auditPending' };
    const blockReasons = {malicious:'protectionMalicious',threshold:'protectionManagedThreshold',unknown:'analysisSimpleIncomplete',
        policy_invalid:'managedPolicyInvalid',context_changed:'linkContextChanged'};
    const cancelKeys = { cancel: 'auditCancelUser', escape: 'auditCancelEscape', destination_changed: 'auditCancelDestination', context_closed: 'auditCancelContext' };
    const verdictLabel = value => {
        if (!value) return t('auditUnavailable');
        const keys = { CLEAN: 'providerNoDetection', MALICIOUS: 'providerMalicious', MALICIOUS_VISUAL: 'providerMalicious', SUSPICIOUS: 'providerSuspicious', PENDING: 'providerPending', UNKNOWN: 'providerUnknown', ERROR: 'providerUnknown', NOT_CHECKED: 'providerUnknown' };
        return Object.hasOwn(keys, value) ? t(keys[value]) : String(value);
    };
    const filters = () => ({ query: $('auditSearch').value, outcome: $('auditOutcome').value, minScore: $('auditMinScore').value,
        from: $('auditFrom').value, to: $('auditTo').value });
    const profileLabel = () => t('auditProfile') + ' · ' + snapshot.profileId;
    const date = value => value == null ? '—' : new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'short', timeStyle: 'medium' }).format(new Date(value));
    const node = (tag, value, className = '') => { const element = document.createElement(tag); element.textContent = value; element.className = className; return element; };
    function render() {
        const rows = Array.from($('auditRows').children);
        const expanded = new Set(rows.filter(row => row.querySelector('details[open]')).map(row => row.dataset.recordId));
        const focusedId = document.activeElement?.localName === 'summary' ? document.activeElement.closest('tr')?.dataset.recordId : null;
        let restoreFocus = null;
        $('auditRows').replaceChildren();
        for (const record of records) {
            const row = document.createElement('tr'); row.dataset.recordId = record.id;
            if (AuditExport.riskyOpened(record)) row.className = 'audit-risky';
            const time = document.createElement('td'); time.append(node('div', date(record.clickedAt)), node('small', date(record.decidedAt)));
            const outcome = AuditExport.outcome(record);
            const decision = node('td', t(decisionKeys[outcome] || 'auditPending'), 'audit-' + outcome.toLowerCase());
            if (record.automaticOpen && outcome === 'OPENED') decision.append(node('small',t('linkOpenedAutomatically')));
            const score = document.createElement('td'); score.append(node('div', record.score == null ? t('auditUnavailable') : record.score + ' / 100'), node('small', t('auditScoreAtDecision') + ': ' + (record.scoreAtDecision == null ? t('auditUnavailable') : record.scoreAtDecision)));
            if (record.riskModelVersion === 2) {
                const decisionHeuristic = record.heuristicScoreAtDecision;
                score.append(node('small',t('auditLocalScore')+' · '+(decisionHeuristic == null ? t('auditUnavailable') : decisionHeuristic+' / 100')));
            }
            const verdict = document.createElement('td'); verdict.append(node('div', t('auditVerdictAtDecision') + ': ' + verdictLabel(record.verdictAtDecision)), node('small', !record.providerAtDecision || record.providerAtDecision === 'none' ? t('auditUnavailable') : record.providerAtDecision));
            const address = document.createElement('td');
            let domain; try { domain = new URL(record.url).host; } catch (error) { domain = '—'; }
            address.appendChild(node('strong', domain));
            const details = document.createElement('details'); details.open = expanded.has(String(record.id)); details.append(node('summary', t('auditDetails')), node('code', record.url));
            details.append(node('p', t('auditEventId') + ': ' + record.id));
            if (record.cancelReason) details.append(node('p', t('auditCancelReason') + ': ' + t(cancelKeys[record.cancelReason] || 'auditCancelUnknown')));
            if (outcome === 'BLOCKED') {
                details.append(node('p', [t(blockReasons[record.blockReason] || 'auditUnavailable'),date(record.blockedAt)].join(' · ')));
                if (record.policyRevision != null) details.append(node('p', t('managedRevision')+' · '+record.policyRevision));
            }
            if (outcome === 'PENDING') details.append(node('p', t('auditPendingExplanation')));
            if (record.check) details.append(node('p', t(({ live: 'checkOrigin_live', stored: 'checkOrigin_stored', none: 'checkOrigin_none' })[record.check.origin] || 'auditUnavailable') + ' · ' + t(({success: 'checkOutcome_success', failed: 'checkOutcome_failed', incomplete: 'analysisSimpleIncomplete', disabled: 'checkOutcome_disabled', permission_denied: 'checkOutcome_permission_denied', missing_key: 'checkOutcome_missing_key', missing_reference: 'checkOutcome_missing_reference', not_requested: 'checkOutcome_not_requested', no_result: 'checkOutcome_no_result', rate_limited: 'checkOutcome_rate_limited', invalid_key: 'checkOutcome_invalid_key'})[record.check.outcome] || 'auditUnavailable') + ' · ' + t('checkAttempted') + ': ' + date(record.check.attemptedAt) + ' · ' + t('checkObserved') + ': ' + date(record.check.observedAt)));
            const errorCode = record.errorCode || record.check?.errorCode;
            const errorDetails = record.errorDetails || record.check?.errorDetails;
            const retryAfter = record.retryAfter || record.check?.retryAfter;
            const httpStatus = record.httpStatus ?? record.check?.httpStatus;
            if (errorCode || errorDetails || retryAfter || httpStatus) {
                const diag = document.createElement('div');
                diag.className = 'audit-diagnostic-block';
                if (Number.isInteger(httpStatus)&&httpStatus>=100&&httpStatus<=599) diag.append(node('p','HTTP '+httpStatus));
                if (errorCode) diag.append(node('p', t('auditErrorCode') + ': ' + errorCode, 'audit-error-code'));
                if (errorDetails) diag.append(node('p', t('auditErrorDetails') + ': ' + errorDetails, 'audit-error-details'));
                if (retryAfter) {
                    const waitText = t('auditRetryAfter') + ': ' + (typeof ThundyI18n !== 'undefined' ? ThundyI18n.get('auditRetryAfterSeconds', [retryAfter]) : `${retryAfter}s`);
                    diag.append(node('p', waitText, 'audit-retry-after'));
                }
                details.append(diag);
            }
            if (record.checkedAt || record.check) details.append(node('p', t('auditFinalResult') + ': ' + verdictLabel(record.verdict) + ' · ' + date(record.checkedAt)));
            details.append(node('strong', t('auditReasonsAtDecision')));
            const historical = document.createElement('ul');
            if (record.reasonsAtDecision == null && record.providerReasonsAtDecision == null) historical.append(node('li', t('auditReasonsMissing')));
            else for (const reason of [...(record.reasonsAtDecision || []), ...(record.providerReasonsAtDecision || [])]) historical.append(node('li', reason));
            details.append(historical, node('strong', t('auditReasonsLatest')));
            const reasons = document.createElement('ul');
            for (const reason of [...(record.reasons || []), ...(record.providerReasons || [])]) reasons.appendChild(node('li', reason));
            if (focusedId === String(record.id)) restoreFocus = details.querySelector('summary');
            details.appendChild(reasons); address.appendChild(details); row.append(time, decision, score, verdict, address); $('auditRows').appendChild(row);
        }
        renderPageState();
        if (focusedId) (restoreFocus || document.querySelector('.audit-table-wrap')).focus();
    }
    function renderPageState() {
        $('auditCount').textContent = t('auditRecords') + (matched != null ? ' · ' + matched + (summary ? ' / ' + summary.total : '') : '');
        $('auditPage').textContent = String(page + 1) + (matched != null ? ' / ' + Math.max(page + 1, Math.ceil(matched / pageSize)) : '');
        $('auditPrevious').disabled = loading || page === 0;
        $('auditNext').disabled = loading || !snapshot?.next;
        $('auditJson').disabled = $('auditCsv').disabled = $('auditShare').disabled = loading || !snapshot;
    }
    async function refreshSummary(kind, currentFilters) {
        try {
            const data = await query(kind,'getLinkAuditSummary',{filters:currentFilters});
            if (!data?.success) return;
            if (kind === 'filtered') matched = data.summary.matched;
            else {
                summary = data.summary;
                if (!Object.values(filters()).some(Boolean)) matched = summary.total;
                $('auditSummary').replaceChildren(...Object.entries(decisionKeys).map(([decision,key]) =>
                    node('div', t(key) + ' · ' + (summary.outcomes[decision] || 0), 'card')),
                    node('div', t('auditRiskyOpened') + ' · ' + summary.risky, 'card'));
            }
            renderPageState();
        } catch (_) { /* summary counts are optional while browsing */ }
    }
    async function loadPage(target, currentFilters = filters()) {
        const generation = ++refreshGeneration;
        loading = true;
        renderPageState();
        $('auditStatus').textContent = t('linkChecking');
        try {
            const data = await query('page','getLinkAuditPage',{filters:currentFilters,cursor:cursors[target]});
            if (generation !== refreshGeneration) return;
            if (!data?.success) throw new Error('Cannot read audit');
            page = target;
            cursors[page + 1] = data.next;
            records = data.records;
            snapshot = data;
            loading = false;
            render();
            $('auditStatus').textContent = profileLabel();
            return true;
        } catch (_) {
            if (generation !== refreshGeneration) return;
            loading = false;
            snapshot = null;
            renderPageState();
            $('auditStatus').textContent = t('auditFailure');
        }
    }
    async function refresh(updateGlobal = false) {
        if (searchTimer != null) clearTimeout(searchTimer);
        cancelQuery('filtered');
        const currentFilters = filters();
        const filtered = Object.values(currentFilters).some(Boolean);
        matched = !filtered && !updateGlobal ? summary?.total ?? null : null;
        cursors = [null];
        if (updateGlobal) void refreshSummary('global');
        const pageReady = loadPage(0,currentFilters);
        const generation = refreshGeneration;
        if (await pageReady && filtered && generation === refreshGeneration) {
            void refreshSummary('filtered',currentFilters);
        }
    }
    async function download(format) {
        if (!snapshot || loading) return;
        const currentFilters = filters();
        try {
            const exported = await browser.runtime.sendMessage({action:'getLinkAudit', filters:currentFilters});
            if (!exported?.success) throw new Error('Cannot export audit');
            const data = AuditExport.filter(exported.records, currentFilters);
            const shared = format === 'share';
            const content = shared ? await AuditExport.json(AuditExport.redacted(data),{kind:'thundy-link-audit-redacted'}) : format === 'json' ? await AuditExport.json(data, { profileId: exported.profileId, extensionVersion: browser.runtime.getManifest().version, retentionDays: exported.retentionDays, maxRecords: exported.maxRecords, filters: currentFilters }) : AuditExport.csv(data);
            const url = URL.createObjectURL(new Blob([content], { type: format !== 'csv' ? 'application/json' : 'text/csv;charset=utf-8' }));
            try { await browser.downloads.download({ url, filename: (shared ? 'thundy-link-audit-redacted-' : 'thundy-link-audit-') + new Date().toISOString().slice(0, 10) + '.' + (shared?'json':format), saveAs: true }); }
            finally { URL.revokeObjectURL(url); }
            $('auditStatus').textContent = t('auditExported');
        } catch (error) { $('auditStatus').textContent = t('auditExportFailed'); }
    }
    $('auditFilters').addEventListener('submit', event => event.preventDefault());
    $('auditFilters').addEventListener('input', () => {
        ++refreshGeneration;
        cancelQuery('page');
        cancelQuery('filtered');
        matched = null;
        loading = true;
        renderPageState();
        clearTimeout(searchTimer);
        searchTimer = setTimeout(refresh,180);
    });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    $('auditRefresh').addEventListener('click', () => void refresh(true));
    document.defaultView.addEventListener('pagehide', () => {
        for (const kind of Object.keys(queries)) cancelQuery(kind);
    });
    $('auditShare').addEventListener('click', () => download('share'));
    for (const [id,format] of [['auditJson','json'],['auditCsv','csv']]) {
        $(id).addEventListener('click', () => {
            fullFormat=format;
            $('auditFullConfirm').showModal();
            $('auditFullCancel').focus();
        });
    }
    $('auditFullCancel').addEventListener('click', () => $('auditFullConfirm').close());
    $('auditFullConfirm').addEventListener('close', () => { fullFormat=null; });
    $('auditFullSave').addEventListener('click', () => {
        const format=fullFormat;
        fullFormat=null;
        $('auditFullConfirm').close();
        if (format) void download(format);
    });
    $('auditPrevious').addEventListener('click', () => { if (!loading && page > 0) void loadPage(page - 1); });
    $('auditNext').addEventListener('click', () => { if (!loading && snapshot?.next) void loadPage(page + 1); });
    $('auditClear').addEventListener('click', () => { $('auditConfirm').showModal(); $('auditKeep').focus(); });
    $('auditKeep').addEventListener('click', () => $('auditConfirm').close());
    $('auditDelete').addEventListener('click', async () => {
        try { const result = await (typeof ThundySettings !== 'undefined' ? ThundySettings.send({action:'clearLinkAudit'}) : browser.runtime.sendMessage({action:'clearLinkAudit'})); if (!result || !result.success) throw new Error('Cannot clear audit'); $('auditConfirm').close(); await refresh(true); }
        catch (error) { $('auditStatus').textContent = t('auditFailure'); }
    });
    void refresh(true);
});
