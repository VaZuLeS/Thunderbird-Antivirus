// Local audit records are independent of provider caches and the optional reporting queue.
const LINK_AUDIT_KEY = 'linkAuditLog';
const LINK_AUDIT_DAYS = 30;
const LINK_AUDIT_LIMIT = 2000;
const LINK_AUDIT_BYTES = 2 * 1024 * 1024;
let linkAuditQueue = Promise.resolve();
let auditDatabase;
const trackedLinkReviews = new Map();
let reviewConfigurationRevision = 0;
const linkAuditSessions = new ExpiringMap(60 * 60 * 1000, () => Date.now(), {
    onEvict: session => {
        untrackLinkReview(session);
        session.stopChecking?.();
    }
});

function untrackLinkReview(session) {
    const tracked = trackedLinkReviews.get(session.analysisKey);
    if (!tracked) return;
    tracked.delete(session);
    if (!tracked.size) trackedLinkReviews.delete(session.analysisKey);
}

function trackLinkReview(session,message) {
    const key = typeof resolveMessageStorageKey === 'function' ? resolveMessageStorageKey(message) : message.headerMessageId;
    session.analysisKey = key || 'message:' + message.id;
    session.reportScope = messageReportOptions(message).reportScope;
    session.findingRevision = 0;
    let tracked = trackedLinkReviews.get(session.analysisKey);
    if (!tracked) trackedLinkReviews.set(session.analysisKey,tracked = new Set());
    tracked.add(session);
}

function captureLinkReviewChange(key,original) {
    const tracked = trackedLinkReviews.get(key);
    if (!tracked?.size) return null;
    const signature = (record,session) => {
        const view = typeof projectOccurrenceReports === 'function' ?
            projectOccurrenceReports(record,session.reportScope,'link') : record;
        const matches = item => canonicalHttpUrl(item?.url) === session.record.url;
        const links = (view?.links || []).filter(matches).map(({created,...link})=>link);
        const history = (view?.analysisReportArchive?.entries || []).filter(entry=>entry.kind === 'link' && matches(entry.resource))
            .map(entry=>entry.resource);
        return JSON.stringify([links,history]);
    };
    const snapshots = Array.from(tracked,session=>[session,signature(original,session)]);
    return record => {
        for (const [session,before] of snapshots) {
            if (!session.terminal && before !== signature(record,session)) session.findingRevision++;
        }
    };
}

function invalidateLinkReviews(key) {
    if (key === undefined) reviewConfigurationRevision++;
    else for (const session of trackedLinkReviews.get(key) || []) session.findingRevision++;
}

function linkReviewRevision(session) {
    const incomplete = typeof ThundyScans !== 'undefined' && ThundyScans.get?.(session.messageId)?.assessmentIncomplete === true;
    return [session.findingRevision,reviewConfigurationRevision,Number(incomplete)].join('.');
}

function pruneLinkAudit(records, now = Date.now()) {
    const retained = records.filter(record => record && Number.isFinite(record.clickedAt) && now - record.clickedAt <= LINK_AUDIT_DAYS * 86400000)
        .sort((a, b) => b.clickedAt - a.clickedAt).slice(0, LINK_AUDIT_LIMIT);
    let size = 2;
    return retained.filter(record => { size += new TextEncoder().encode(JSON.stringify(record)).length + 1; return size <= LINK_AUDIT_BYTES; });
}

const LINK_AUDIT_WAIT = 5000;
function auditTimeout() { return Object.assign(new Error('Local audit storage timed out'), {code:'AUDIT_STORAGE_TIMEOUT'}); }
function withinAuditDeadline(work, deadline, fallback) {
    let timer;
    return Promise.race([work, new Promise((resolve, reject) => {
        timer = setTimeout(() => fallback ? resolve(fallback()) : reject(auditTimeout()), Math.max(0, deadline - Date.now()));
    })]).finally(() => clearTimeout(timer));
}

function queueLinkAudit(run, deadline) {
    let expired = false;
    const check = () => { if (expired || Date.now() >= deadline) throw auditTimeout(); };
    const job = linkAuditQueue.then(async () => {
        check();
        return run(check);
    });
    linkAuditQueue = job.catch(() => {});
    // A delayed commit must finish before a second edit may proceed.
    return withinAuditDeadline(job, deadline).catch(error => { expired = true; throw error; });
}

function editLinkAudit(edit, {readOnly = false, deadline, operation} = {}) {
    return queueLinkAudit(async check => {
        const configured = typeof ThundySecurity === 'undefined' ? null : await ThundySecurity.auditConfiguration?.();
        const limits = configured?.invalid ? {maxRecords:null,retentionDays:null} : configured || {maxRecords:LINK_AUDIT_LIMIT,retentionDays:LINK_AUDIT_DAYS};
        const custom = limits.maxRecords !== LINK_AUDIT_LIMIT || limits.retentionDays !== LINK_AUDIT_DAYS;
        const marker = operation && typeof indexedDB !== 'undefined' ? await browser.storage.local.get('linkAuditIndexed') : {};
        if (operation && (custom || marker.linkAuditIndexed)) return indexedLinkAudit(operation,limits,check);
        const stored = await browser.storage.local.get([LINK_AUDIT_KEY, 'linkAuditProfileId']);
        check();
        const original = Array.isArray(stored[LINK_AUDIT_KEY]) ? stored[LINK_AUDIT_KEY] : [];
        const records = pruneLinkAudit(original);
        const result = edit(records);
        const profileId = stored.linkAuditProfileId || crypto.randomUUID();
        const unchanged = readOnly && stored.linkAuditProfileId && original.length === records.length && records.every((record, index) => record === original[index]);
        check();
        if (!unchanged) await browser.storage.local.set({ [LINK_AUDIT_KEY]: readOnly ? records : pruneLinkAudit(records), linkAuditProfileId: profileId });
        return { result, profileId, limits:{...limits,maxBytes:LINK_AUDIT_BYTES} };
    }, deadline ?? Date.now() + LINK_AUDIT_WAIT);
}

function openAuditDatabase() {
    auditDatabase ??= new Promise((resolve,reject) => {
        const request = indexedDB.open('thundy-link-audit',1);
        request.onupgradeneeded = () => {
            request.result.createObjectStore('events',{keyPath:'id'}).createIndex('clickedAt','clickedAt');
            request.result.createObjectStore('metadata');
        };
        request.onsuccess = () => {
            const db = request.result;
            db.onversionchange = () => { db.close(); auditDatabase = null; };
            resolve(db);
        };
        request.onerror = () => reject(request.error);
    }).catch(error => { auditDatabase = null; throw error; });
    return auditDatabase;
}

function auditTransaction(db, run) {
    return new Promise((resolve,reject) => {
        const transaction = db.transaction(['events','metadata'],'readwrite');
        let value;
        transaction.oncomplete = () => resolve(value);
        transaction.onabort = () => reject(transaction.error || Error('Audit transaction aborted'));
        run(transaction.objectStore('events'),transaction.objectStore('metadata'),result=>{value=result;});
    });
}

function pruneIndexedAudit(events, limits, done) {
    const cutoff = limits.retentionDays === null ? -Infinity : Date.now() - limits.retentionDays * 86400000;
    if (cutoff === -Infinity && limits.maxRecords === null) { done(); return; }
    const count = events.count();
    count.onsuccess = () => {
        let excess = limits.maxRecords === null ? 0 : count.result - limits.maxRecords;
        const request = events.index('clickedAt').openCursor();
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor || excess <= 0 && cursor.key >= cutoff) { done(); return; }
            cursor.delete();
            excess--;
            cursor.continue();
        };
    };
}

async function indexedLinkAudit(operation, limits, check) {
    const db = await openAuditDatabase();
    const stored = await browser.storage.local.get(['linkAuditIndexed','linkAuditProfileId',LINK_AUDIT_KEY]);
    check();
    let profileId = stored.linkAuditProfileId;
    if (!stored.linkAuditIndexed || !profileId) {
        profileId = await auditTransaction(db,(events,metadata,done) => {
            const request = metadata.get('profileId');
            request.onsuccess = () => {
                if (request.result) { done(request.result); return; }
                const id = profileId || crypto.randomUUID();
                const legacy = Array.isArray(stored[LINK_AUDIT_KEY]) ? stored[LINK_AUDIT_KEY] : [];
                for (const event of legacy) if (event?.id && Number.isFinite(event.clickedAt)) events.put(event);
                metadata.put(id,'profileId');
                done(id);
            };
        });
        await browser.storage.local.set({linkAuditIndexed:true,linkAuditProfileId:profileId,[LINK_AUDIT_KEY]:[]});
    }
    check();
    const result = await auditTransaction(db,(events,_,done) => {
        const index = events.index('clickedAt');
        if (operation.type === 'clear') { events.clear(); return; }
        if (operation.type === 'insert') events.put(operation.record);
        if (operation.type === 'update') {
            const request = events.get(operation.id);
            request.onsuccess = () => {
                const event = request.result;
                if (!event) { done(false); return; }
                events.put({...event,...operation.changes});
                done(true);
            };
            return;
        }
        pruneIndexedAudit(events,limits,()=>{
            if (operation.type === 'query') { done(db); return; }
            if (operation.type !== 'read') return;
            const request = index.getAll();
            request.onsuccess = () => done(request.result.reverse());
        });
    });
    return {result,profileId,limits:{...limits,maxBytes:null}};
}

function reportLinkAuditFailure() {
    Logger.warn('Local link audit could not be persisted');
    notify('notificationTitleError', 'auditFailure');
}

function auditSessionKey(request, sender) {
    if (!sender || !sender.tab || sender.tab.id == null || typeof request.interactionId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(request.interactionId)) return null;
    return sender.tab.id + ':' + request.interactionId;
}

async function updateLinkAudit(id, changes, options) {
    changes = copyAuditValue(changes);
    const { result } = await editLinkAudit(records => {
        const record = records.find(record => record.id === id);
        if (!record) return false; // Retention or explicit deletion removed this interaction.
        Object.assign(record, changes);
        return pruneLinkAudit(records).some(retained => retained.id === id);
    }, {...options,operation:{type:'update',id,changes}});
    return result;
}

async function handleAuditedLinkCheck(request, sender) {
    const clickedAt = Date.now();
    const deadline = clickedAt + LINK_AUDIT_WAIT;
    const bounded = (work, fallback) => withinAuditDeadline(work, deadline, () => fallback);
    const key = auditSessionKey(request, sender);
    if (!key || linkAuditSessions.has(key)) return { status: 'ERROR', auditSaved: false };
    if (linkAuditSessions.size >= LINK_AUDIT_LIMIT) linkAuditSessions.delete(linkAuditSessions.keys().next().value);
    const session = { auditSaved: true, url: request.url, messageId: request.messageId, checked: false, terminal: false, opening: false, score: null, local: {state:'pending',score:null,reasons:[],observedAt:null,scope:'link-in-message'} };
    const controller = new AbortController();
    session.stopChecking = () => controller.abort();
    linkAuditSessions.set(key, session);
    session.ready = withinAuditDeadline((async () => {
        const url = new URL(request.url);
        if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid link scheme');
        const message = await getFirstDisplayedMessage(sender.tab.id, { throwOnError: true });
        if (!message || message.id !== request.messageId) throw new Error('Message context changed');
        const record = { id: crypto.randomUUID(), clickedAt, decidedAt: null, messageId: message.id, url: url.href, score: null, scoreSource: 'decision-message-and-link', riskModelVersion: 2, heuristicScore: null, heuristicScoreAtDecision: null, scoreAtDecision: null, verdict: 'UNKNOWN', verdictAtDecision: null, providerAtDecision: null, provider: 'none', reasons: [], outcome: 'PENDING', cancelReason: null, openAttempts: 0, extensionVersion: browser.runtime.getManifest().version };
        session.record = record;
        trackLinkReview(session,message);
        session.auditReady = (async () => { try {
            if (new TextEncoder().encode(JSON.stringify(record)).length + 2 > LINK_AUDIT_BYTES) throw new Error('Audit event exceeds retention budget');
            const initial = copyAuditValue(record);
            await editLinkAudit(records => records.unshift(initial), {deadline,operation:{type:'insert',record:initial}});
            return true;
        }
        catch (error) { session.auditSaved = false; reportLinkAuditFailure(); return false; } })();
        return message;
    })(), deadline);
    try {
        const message = await session.ready;
        // Read policy while checks are running. Starting it only at the end
        // would incorrectly exhaust its budget after a provider timeout.
        const security = typeof ThundyLinkSecurity === 'undefined' ? Promise.resolve(null) : bounded(
            Promise.resolve().then(() => ThundySecurity.effective()).catch(() => null), null);
        const securityEnabled = security.then(saved => saved?.policy || (typeof ThundyLinkSecurity === 'undefined' ? false : 'unavailable'));
        const managedAssessment = securityEnabled.then(policy => policy?.managed && !policy.invalid ?
            ThundyLinkSecurity.evaluate(session,sender).catch(() => null) : null);
        let localActive=true;
        const localCheck = (async () => {
            try {
                const fullMessage = await readFullForAnalysis(message);
                const messageText = extractTextFromParts(fullMessage.parts || fullMessage);
                const options = await collectThreatEvaluationOptions({ message, fullMessage, filteredUrls: [request.url], messageText, allowExternal: false });
                const threat = calculateThreatScore(message.author, [request.url], options);
                if(!localActive)return;
                session.score = Number.isFinite(threat.score) ? Math.max(0, Math.min(100, threat.score)) : null;
                session.heuristicScore = Number.isFinite(threat.heuristicScore) ? threat.heuristicScore : null;
                session.scoredAt = Date.now();
                session.local = {state:session.score===null?'failed':typeof localContentCoverage==='function'?localContentCoverage(fullMessage).state:'checked',score:session.heuristicScore ?? session.score,decisionScore:session.score,providerReasons:copyAuditValue((threat.providerReasons||[]).slice(0,20)),reasons:copyAuditValue((threat.heuristicReasons||threat.reasons||[]).slice(0,20)),reasonDetails:copyAuditValue((threat.reasonDetails||[]).slice(0,20)),observedAt:session.scoredAt,scope:'link-in-message'};
                session.local.localRawScore = threat.localRawScore;
                session.local.localContributions = copyAuditValue((threat.localContributions || []).slice(0,20));
                session.reasons = copyAuditValue((threat.reasons || []).slice(0, 20));
                session.reasonDetails = copyAuditValue((threat.reasonDetails || []).slice(0, 20));
            } catch (error) { if(localActive){session.score = null;session.local={state:'failed',score:null,reasons:[],observedAt:null,scope:'link-in-message'};} }
        })();
        const localReady=bounded(localCheck,null).finally(()=>{localActive=false;if(session.local.state==='pending')session.local={...session.local,state:'failed',reason:'timeout'};});
        const unavailable={status:'UNKNOWN',provider:'none',check:{origin:'none',outcome:'no_result',errorCode:'LINK_CHECK_TIMEOUT',attemptedAt:clickedAt,observedAt:null}};
        const enabled = await securityEnabled;
        const wait = enabled?.waitForResults === true;
        const providerDeadline = wait ? Date.now() + 30000 : deadline;
        const initialRevision = linkReviewRevision(session);
        const check = enabled === 'unavailable' ? Promise.resolve(unavailable) : new Promise(resolve => {
            if (wait) {
                controller.signal.addEventListener('abort',()=>resolve(unavailable),{once:true});
                if (controller.signal.aborted) return resolve(unavailable);
            }
            let progress = 0;
            Promise.resolve().then(()=>handleCheckLinkState(request,sender,resolve,{
                waitForResults:wait,deadline:providerDeadline,signal:controller.signal,settingsHelp:true,
                onProgress:wait ? result => {
                    if (!controller.signal.aborted && !session.terminal) session.progress = {
                        waiting:true, version:++progress, scans:result.scans, pending:result.pending
                    };
                } : null
            })).catch(()=>resolve(unavailable));
        });
        const {incidentEvidence,...verdict} = await withinAuditDeadline(check,providerDeadline,() => {
            const progress = session.progress;
            return progress ? {...unavailable,scans:progress.scans,pending:progress.pending,attempted:progress.scans.length > 0} : unavailable;
        });
        controller.abort();
        if (wait && session.terminal) return {status:'ERROR',auditSaved:session.auditSaved};
        adoptLinkScanResult(session,verdict,incidentEvidence);
        await localReady;
        const finalDeadline = wait ? Date.now() + LINK_AUDIT_WAIT : deadline;
        let saved = false;
        try { if (await session.auditReady) saved = await updateLinkAudit(session.record.id, {
            score: session.score, heuristicScore:session.heuristicScore, scoredAt: session.scoredAt || null,
            reasons: session.reasons || [], reasonDetails: session.reasonDetails || [],
            verdict: session.verdict,
            provider: session.provider,
            checkedAt: verdict.check?.origin === 'live' && verdict.check.outcome === 'success' ? verdict.check.observedAt : null,
            check: verdict.check || null,
            errorCode: verdict.check?.errorCode || verdict.errorCode || null,
            errorDetails: verdict.check?.errorDetails || verdict.errorDetails || null,
            httpStatus: verdict.check?.httpStatus ?? null,
            retryAfter: verdict.check?.retryAfter || verdict.retryAfter || null,
            providerReasons: (verdict.reasons || []).slice(0, 20)
        }, {deadline:finalDeadline}); }
        catch (error) { reportLinkAuditFailure(); }
        if (session.terminal) return {status:session.verdict,auditSaved:saved};
        let protection=null, assessment;
        if (enabled?.enabled || Number.isInteger(enabled?.autoOpenBelow)) {
            const fallback = enabled.managed || enabled.invalid ? {mode:'block',reason:enabled.invalid?'policy_invalid':'context_changed',revision:enabled.revision} :
                {required:true,reason:'context_changed'};
            if (enabled.managed) {
                assessment = wait ? await withinAuditDeadline(ThundyLinkSecurity.evaluate(session,sender).catch(()=>null),finalDeadline,()=>null) :
                    await bounded(managedAssessment,null);
                protection = assessment ? ThundySecurity.decision(assessment.policy,
                    {...assessment.input,verdict:session.verdict,check:session.check}) : fallback;
            } else {
                assessment = enabled.invalid ? null : await withinAuditDeadline(ThundyLinkSecurity.evaluate(session,sender).catch(() => null),finalDeadline,()=>null);
                protection = assessment?.decision || fallback;
            }
            if (enabled.managed) {
                session.managedDecision = protection;
                if (protection.mode === 'block') {
                    void updateLinkAudit(session.record.id,{blockedAt:Date.now(),blockReason:protection.reason,policyRevision:protection.revision}).catch(reportLinkAuditFailure);
                }
                void reportManagedLinkAttempt(session,protection,assessment);
            }
        } else if (enabled === 'unavailable') protection = {required:true,reason:'context_changed'};
        if (protection && assessment) protection = linkDecisionPresentation(protection,assessment);
        const auditSaved = saved && session.auditSaved;
        session.localOnly = verdict.attempted === false && verdict.check?.outcome === 'not_requested';
        session.automaticEligible = !!(auditSaved && assessment && automaticLinkOpening(assessment.policy,
            {...assessment.input,verdict:session.verdict,check:session.check},protection,session));
        session.palette = (await security)?.managed?.severityColors;
        session.review = linkReview(session,verdict,protection,auditSaved);
        session.reviewRevision = Array.isArray(verdict.scans) ? initialRevision : null;
        return {...session.review,revision:session.reviewRevision,autoOpen:session.automaticEligible};
    } catch (error) {
        // Consume ready rejection even when cancellation arrives while initialising.
        reportLinkAuditFailure();
        return { status: 'ERROR', score: session.score, local:{...session.local,state:'failed'}, auditSaved: false };
    }
}

function adoptLinkScanResult(session,result,incidentEvidence) {
    session.linkScanResult = result;
    session.incidentEvidence = incidentEvidence;
    session.providerReasons = copyAuditValue((result.reasons || []).slice(0,20));
    session.check = result.check || null;
    session.scanReports = new Map((result.scans || []).filter(row=>row.report).map(row=>[row.provider,row.report]));
    session.verdict = result.status || 'UNKNOWN';
    session.provider = result.provider || 'none';
    session.checked = true;
    session.providerCheckedAt = Date.now();
}

function linkReview(session,result,protection,auditSaved) {
    const presentation = typeof ThundySeverity === 'undefined' ? null : ThundySeverity.presentation({
        mode:protection?.mode || (protection?.required ? 'approval' : result.status === 'SUSPICIOUS' ? 'warn' : undefined),
        score:protection?.score ?? session.score, incomplete:result.check?.outcome !== 'success' || session.local.state !== 'checked',
        malicious:['MALICIOUS','MALICIOUS_VISUAL'].includes(result.status) || protection?.reason === 'malicious'
    },session.palette);
    return {...result,scans:result.scans || [],score:session.score,local:copyAuditValue(session.local),protection,auditSaved,presentation};
}

function preserveLinkReviewEvidence(previous = [], current) {
    const rows = new Map(current.map(row=>[row.provider,row]));
    const rank = {unknown:0,no_detection:1,suspicious:2,malicious:3};
    for (const old of previous) {
        const row = rows.get(old.provider);
        if (old.check?.outcome === 'rate_limited' && row?.completion === 'pending' && !row.check &&
            old.job === row.job && old.observedAt === row.observedAt) {
            rows.set(old.provider,{...row,check:old.check,completion:old.completion});
            continue;
        }
        const newer = row?.completion === 'complete' && row.verdict !== 'unknown' &&
            Number.isFinite(row.observedAt) && row.observedAt > (old.observedAt ?? -Infinity);
        if ((rank[old.verdict] ?? 0) < 2 || newer || (rank[row?.verdict] ?? 0) >= rank[old.verdict]) continue;
        const {reference,source,observedAt,report,detections,verdict} = old;
        rows.set(old.provider,{
            provider:old.provider,completion:'unknown',...row,verdict,reference,source,observedAt,report,detections,retained:true
        });
    }
    return [...rows.values()];
}

async function readLinkInteractionStatus(request,sender) {
    const session = linkAuditSessions.get(auditSessionKey(request,sender));
    const usable = () => session && !session.terminal && session.url === request.url && session.messageId === request.messageId;
    if (!usable()) return {success:false};
    if ((await getFirstDisplayedMessage(sender.tab.id))?.id !== session.messageId) return {success:false,contextChanged:true};
    if (!usable() || !session.review || session.opening) return {success:!!usable(),progress:session.progress};
    const revision = linkReviewRevision(session);
    const response = () => request.revision != null && request.revision === session.reviewRevision ?
        {success:true,revision:session.reviewRevision} : {success:true,revision:session.reviewRevision,review:session.review};
    if (session.reviewRead || (request.revision !== undefined && session.reviewRevision === revision)) return response();
    session.reviewRead = true;
    try {
        const deadline = Date.now() + LINK_AUDIT_WAIT;
        const next = await withinAuditDeadline(new Promise(resolve => {
            Promise.resolve(handleCheckLinkState(request,sender,resolve,{waitForResults:false,settingsHelp:true,deadline})).catch(()=>resolve(null));
        }),deadline,()=>null);
        if (!usable() || (await getFirstDisplayedMessage(sender.tab.id))?.id !== session.messageId) return {success:false,contextChanged:true};
        if (!next?.scans || session.opening || revision !== linkReviewRevision(session)) return response();
        const {incidentEvidence,...result} = next;
        // A fresh GET can carry a rate limit that is absent from the stored snapshot.
        // Keep that check until the corresponding stored provider changes.
        const previous = session.linkScanResult;
        result.scans = preserveLinkReviewEvidence(previous.scans,result.scans);
        const limited = result.scans.find(row=>row.check?.outcome === 'rate_limited');
        if (limited && result.check?.outcome === 'incomplete') result.check = limited.check;
        result.pending = result.scans.some(row=>row.completion === 'pending');
        if (previous.status === 'MALICIOUS' || previous.status === 'MALICIOUS_VISUAL' || previous.status === 'SUSPICIOUS') {
            const adverse = result.scans.find(row=>row.verdict === 'malicious') || result.scans.find(row=>row.verdict === 'suspicious');
            if (adverse && !['MALICIOUS','MALICIOUS_VISUAL'].includes(result.status)) {
                result.status = adverse.verdict === 'malicious' ? 'MALICIOUS' : 'SUSPICIOUS';
                result.provider = adverse.provider === 'hybridanalysis' ? 'Hybrid Analysis' : 'urlscan.io';
            }
        }
        const scanKey = value => JSON.stringify([value.status,value.check?.outcome,value.scans,value.settingsActions]);
        const sameEvidence = scanKey(previous) === scanKey(result);
        const sameConfiguration = session.reviewRevision?.split('.')[1] === revision.split('.')[1];
        if (sameEvidence && sameConfiguration) {
            session.reviewRevision = revision;
            return response();
        }
        const saved = await ThundySecurity.effective();
        const assessment = saved.policy?.enabled && !saved.policy.invalid ?
            await ThundyLinkSecurity.evaluate({...session,verdict:result.status,check:result.check},sender) : null;
        if ((await getFirstDisplayedMessage(sender.tab.id))?.id !== session.messageId || !usable()) return {success:false,contextChanged:true};
        if (session.opening || revision !== linkReviewRevision(session) ||
            assessment && typeof ThundyScans !== 'undefined' && ThundyScans.revision(session.messageId) !== assessment.scanRevision) return response();
        adoptLinkScanResult(session,result,incidentEvidence);
        const protection = assessment ? linkDecisionPresentation(assessment.decision,assessment) :
            saved.policy?.invalid ? {mode:'block',reason:'policy_invalid'} : null;
        if (saved.policy?.managed && protection) {
            session.managedDecision = protection;
            const block = protection.mode === 'block' ? {blockedAt:Date.now(),blockReason:protection.reason,policyRevision:protection.revision} : {};
            void updateLinkAudit(session.record.id,{verdict:session.verdict,provider:session.provider,check:session.check,
                providerReasons:session.providerReasons,...block}).catch(reportLinkAuditFailure);
            void reportManagedLinkAttempt(session,protection,assessment);
        }
        session.review = linkReview(session,result,protection,session.review.auditSaved);
        session.reviewRevision = revision;
        return response();
    } catch (_) {
        return usable() ? response() : {success:false};
    } finally {
        session.reviewRead = false;
    }
}

function automaticLinkOpening(policy, input, decision, session) {
    const {autoOpenBelow,threshold,enabled} = policy;
    const complete = input.verdict === 'CLEAN' && input.check?.outcome === 'success';
    const localOnly = !policy.managed && session.localOnly && input.check?.outcome === 'not_requested';
    return Number.isInteger(autoOpenBelow) && !policy.invalid && !!decision && !decision.required &&
        (!decision.mode || decision.mode === 'allow') && (Number.isFinite(input.score) && input.score < autoOpenBelow) &&
        (!enabled || input.score < threshold) && input.coverage === 'checked' && (complete || localOnly) &&
        !input.malicious && !input.suspicious && session.local?.state === 'checked';
}

function linkDecisionPresentation(decision, assessment) {
    const providers = {hybridanalysis:'Hybrid Analysis',urlscan:'urlscan.io'};
    const evidence = assessment.incidentEvidence || [];
    return {...decision, managed:assessment.policy.managed === true, threshold:assessment.policy.threshold,
        score:assessment.input.score,
        providers:[...new Set(evidence.filter(row => row.verdict === 'malicious').map(row => providers[row.provider]).filter(Boolean))]};
}

async function reportManagedLinkAttempt(session,decision,assessment) {
    if (typeof ThundyIncidentReporting === 'undefined' || !['malicious','threshold'].includes(decision.reason)) return;
    const { reporting } = await ThundyManagedPolicy.read();
    if (!reporting?.endpoint || session.incidentReported ||
        decision.reason === 'threshold' && reporting.mode !== 'suspicious') return;
    session.incidentReported = true;
    const evidence = [...(session.incidentEvidence || []),...(assessment?.incidentEvidence || [])];
    const phishing = session.verdict === 'MALICIOUS_VISUAL' || evidence.some(row => row.verdict === 'malicious' &&
        row.detections?.some(entry=>entry.kind==='category' && ['phishing','phishing_shop'].includes(entry.value)));
    await ThundyIncidentReporting.capture({id:session.record.id,kind:'link_open',mode:decision.mode,reason:decision.reason,
        finding:phishing ? 'phishing' : 'malicious',indicator:session.url,
        score:assessment?.input.score,threshold:assessment?.policy.threshold,
        evidence});
}

function copyAuditValue(value) { return value == null ? null : JSON.parse(JSON.stringify(value)); }

function decisionReasons(session, decidedAt) {
    return {
        reasonsAtDecision: session.scoredAt <= decidedAt ? copyAuditValue(session.reasons || []) : null,
        reasonDetailsAtDecision: session.scoredAt <= decidedAt ? copyAuditValue(session.reasonDetails || []) : null,
        providerReasonsAtDecision: session.checked && session.providerCheckedAt <= decidedAt ? copyAuditValue(session.providerReasons || []) : null,
        checkAtDecision: session.checked && session.providerCheckedAt <= decidedAt ? copyAuditValue(session.check) : null
    };
}

async function handleCancelAuditedLink(request, sender) {
    const session = linkAuditSessions.get(auditSessionKey(request, sender));
    if (!session || session.url !== request.url || session.messageId !== request.messageId || session.opening || session.terminal) return { success: false };
    const decidedAt = Date.now();
    session.terminal = true;
    untrackLinkReview(session);
    session.stopChecking?.();
    const deadline = decidedAt + LINK_AUDIT_WAIT;
    const reason = ['cancel', 'escape', 'destination_changed', 'context_closed'].includes(request.reason) ? request.reason : 'cancel';
    const changes = { outcome:'ABORTED', decidedAt, cancelReason:reason, scoreAtDecision:session.scoredAt <= decidedAt ? session.score : null, heuristicScoreAtDecision:session.scoredAt <= decidedAt ? session.heuristicScore ?? null : null, verdictAtDecision:session.verdict || 'UNKNOWN', providerAtDecision:session.provider || 'none', ...decisionReasons(session, decidedAt) };
    try {
        await withinAuditDeadline(session.ready, deadline);
        if (!await withinAuditDeadline(session.auditReady, deadline)) return {success:false};
        const saved = await updateLinkAudit(session.record.id, changes, {deadline});
        return { success: saved };
    } catch (error) { reportLinkAuditFailure(); return { success: false }; }
}

async function openAuditedScanReport(request,sender) {
    const session = linkAuditSessions.get(auditSessionKey(request,sender));
    if (!session?.checked || session.terminal || session.url !== request.url || session.messageId !== request.messageId) return {success:false};
    const report = session.scanReports?.get(request.provider);
    if (!report || (await getFirstDisplayedMessage(sender.tab.id))?.id !== session.messageId) return {success:false};
    await browser.windows.openDefaultBrowser(report);
    return {success:true};
}

async function finishLinkHandoff(session, result, granted) {
    session.record.openAttempts++;
    session.terminal = result.success || session.handoffUnconfirmed === true;
    if (session.terminal) untrackLinkReview(session);
    const decidedAt = Date.now();
    const deadline = decidedAt + LINK_AUDIT_WAIT;
    const {automaticOpen,...authorization} = granted || {};
    const changes = {outcome:result.success ? 'OPENED' : 'OPEN_ERROR', decidedAt, openAttempts:session.record.openAttempts,
        scoreAtDecision:session.score, heuristicScoreAtDecision:session.heuristicScore ?? null,
        verdictAtDecision:session.verdict || 'UNKNOWN', providerAtDecision:session.provider || 'none',
        ...decisionReasons(session, decidedAt),...authorization,...(automaticOpen && result.success ? {automaticOpen:true} : {})};
    try {
        if (await withinAuditDeadline(session.auditReady, deadline)) {
            const saved = await updateLinkAudit(session.record.id, changes, {deadline});
            if (automaticOpen && !saved) reportLinkAuditFailure();
            return {...result,auditSaved:saved};
        }
    } catch (_) { reportLinkAuditFailure(); }
    return {...result,auditSaved:false};
}

async function handleOpenAuditedLink(request, sender, {approval} = {}) {
    const session = linkAuditSessions.get(auditSessionKey(request, sender));
    if (!session || session.url !== request.url || session.messageId !== request.messageId || !session.checked || session.opening || session.terminal) return { success: false };
    session.opening = true;
    let dispatched = false;
    try {
        await withinAuditDeadline(session.ready, Date.now() + LINK_AUDIT_WAIT);
        if (request.automatic === true && (!session.automaticEligible || typeof ThundyLinkSecurity === 'undefined' ||
            !await updateLinkAudit(session.record.id,{automaticRequestedAt:Date.now()}))) {
            return {success:false,code:'LINK_AUTOMATIC_UNAVAILABLE',auditSaved:false};
        }
        const result = await handleOpenCheckedLink(request, sender, {deferHandoff:true,approval});
        if (result.handoff) {
            dispatched = true;
            const deadline = Date.now() + LINK_AUDIT_WAIT;
            const receipt = result.handoff.then(value=>finishLinkHandoff(session,value,result.granted))
                .finally(()=>{session.opening=false;});
            const acknowledgement = await withinAuditDeadline(result.handoff,deadline,()=>{
                session.handoffUnconfirmed = true;
                return null;
            });
            return acknowledgement ? await receipt : {success:false,code:'LINK_HANDOFF_PENDING',auditSaved:session.auditSaved};
        }
        if (result.required || ['LINK_AUTOMATIC_UNAVAILABLE','LINK_CHECK_REQUIRED','LINK_CONTEXT_CHANGED','MESSAGE_CONTEXT_CHANGED',
            'APPROVAL_CHANGED','LINK_PREFLIGHT_TIMEOUT','LINK_HANDOFF_PENDING','LINK_SCHEME_INVALID'].includes(result.code)) {
            return {...result,auditSaved:session.auditSaved};
        }
        return await finishLinkHandoff(session,result);
    } catch (_) { reportLinkAuditFailure(); return { success: false, auditSaved: false }; }
    finally { if (!dispatched) session.opening = false; }
}

async function readLinkAudit(filters) {
    if (!filters) {
        const {result,profileId,limits} = await editLinkAudit(records => records, {readOnly:true,operation:{type:'read'}});
        return {records:result,profileId,...limits};
    }
    const records = [];
    const {profileId,limits} = await scanLinkAudit(filters,null,(record,matched) => { if (matched) records.push(record); });
    return {records,profileId,...limits};
}

const LINK_AUDIT_PAGE_SIZE = 50;
const LINK_AUDIT_READ_BATCH = 256;

function readAuditBatch(db, before, {from,to}) {
    return new Promise((resolve,reject) => {
        const transaction = db.transaction('events','readonly');
        const index = transaction.objectStore('events').index('clickedAt');
        const end = Math.min(to,before?.[0] ?? Infinity);
        if (from > end) { resolve([]); return; }
        const range = Number.isFinite(from) && Number.isFinite(end) ? IDBKeyRange.bound(from,end) :
            Number.isFinite(from) ? IDBKeyRange.lowerBound(from) :
                Number.isFinite(end) ? IDBKeyRange.upperBound(end) : null;
        const request = index.openCursor(range,'prev');
        const entries = [];
        request.onsuccess = () => {
            const cursor = request.result;
            if (!cursor) return;
            if (before && cursor.key === before[0]) {
                if (cursor.primaryKey > before[1]) {
                    cursor.continuePrimaryKey(before[0],before[1]);
                    return;
                }
                if (cursor.primaryKey === before[1]) { cursor.continue(); return; }
            }
            entries.push(cursor.value);
            if (entries.length < LINK_AUDIT_READ_BATCH) cursor.continue();
        };
        transaction.oncomplete = () => resolve(entries);
        transaction.onabort = () => reject(transaction.error || Error('Audit read aborted'));
    });
}

const auditCursor = record => [record.clickedAt,record.id];
async function scanLinkAudit(filters, before, visit, signal) {
    signal?.throwIfAborted();
    const match = AuditExport.matcher(filters);
    const range = AuditExport.dateRange(filters);
    const context = await editLinkAudit(records => records, {readOnly:true,operation:{type:'query'}});
    const {result,profileId,limits} = context;
    if (Array.isArray(result)) {
        const ordered = result.slice().sort((a,b) => b.clickedAt - a.clickedAt || (a.id > b.id ? -1 : a.id < b.id ? 1 : 0));
        for (const row of ordered) {
            if (before && (row.clickedAt > before[0] || row.clickedAt === before[0] && row.id >= before[1])) continue;
            if (visit(row,match(row)) === false) break;
        }
    } else {
        for (let cursor = before; ;) {
            signal?.throwIfAborted();
            const batch = await readAuditBatch(result,cursor,range);
            signal?.throwIfAborted();
            for (const row of batch) {
                if (visit(row,match(row)) === false) return {profileId,limits};
            }
            if (batch.length < LINK_AUDIT_READ_BATCH) break;
            cursor = auditCursor(batch[batch.length-1]);
        }
    }
    return {profileId,limits};
}

async function readLinkAuditPage(filters, cursor, signal) {
    if (cursor != null && (!Array.isArray(cursor) || cursor.length !== 2 ||
        !Number.isFinite(cursor[0]) || typeof cursor[1] !== 'string')) throw Error('Invalid audit cursor');
    const records = [];
    let next = null;
    const {profileId,limits} = await scanLinkAudit(filters,cursor,(row,matched) => {
        if (!matched) return;
        if (records.length === LINK_AUDIT_PAGE_SIZE) {
            next = auditCursor(records[records.length-1]);
            return false;
        }
        records.push(row);
    },signal);
    return {records,next,profileId,...limits};
}

async function summarizeLinkAudit(filters, signal) {
    const summary = {total:0,matched:0,risky:0,outcomes:{}};
    await scanLinkAudit(filters,null,(row,matched) => {
        summary.total++;
        if (matched) summary.matched++;
        if (AuditExport.riskyOpened(row)) summary.risky++;
        const outcome = AuditExport.outcome(row);
        if (['OPENED','BLOCKED','ABORTED','OPEN_ERROR','PENDING'].includes(outcome)) {
            summary.outcomes[outcome] = (summary.outcomes[outcome] || 0) + 1;
        }
    },signal);
    return summary;
}

const runningAuditQueries = new Map();
function auditQueryKey(request,sender) {
    return Number.isInteger(sender.tab?.id) && typeof request.requestId === 'string' &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(request.requestId) ? sender.tab.id + ':' + request.requestId : null;
}

async function runAuditQuery(request,sender) {
    const key = auditQueryKey(request,sender);
    if (key && runningAuditQueries.has(key)) throw Error('Duplicate audit query');
    const controller = new AbortController();
    if (key) runningAuditQueries.set(key,controller);
    try {
        return request.action === 'getLinkAuditPage' ? await readLinkAuditPage(request.filters,request.cursor,controller.signal) :
            {summary:await summarizeLinkAudit(request.filters,controller.signal)};
    } finally {
        if (key) runningAuditQueries.delete(key);
    }
}

function cancelAuditQuery(request,sender) {
    runningAuditQueries.get(auditQueryKey(request,sender))?.abort();
}

const prepareLinkAudit = () => editLinkAudit(()=>{}, {readOnly:true,operation:{type:'prune'}});
const clearLinkAuditRecords = () => editLinkAudit(records=>{records.length=0;},{operation:{type:'clear'}});

function isLinkAuditAdminPage(sender) {
    return !!sender && sender.url === browser.runtime.getURL('audit.html');
}
