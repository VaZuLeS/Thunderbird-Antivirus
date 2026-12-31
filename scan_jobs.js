/* Shared background coordinator. No popup owns network work or polling timers. */
function createScanCoordinator(env) {
    const MAX_JOBS = 200;
    const jobs=new Map(),preparations=new Set();let queue=Promise.resolve(),generation=0;
    const serial=fn=>{const next=queue.then(fn);queue=next.catch(()=>{});return next;};
    const active=job=>!!job&&jobs.get(job.messageId)===job&&!job.controller.signal.aborted&&job.generation===generation&&env.now()<job.deadline&&(!env.valid||env.valid(job));
    const assert=job=>{if(!active(job))throw Object.assign(Error('SCAN_CANCELLED'),{code:'SCAN_CANCELLED'});};
    const snapshot=job=>job?{schemaVersion:1,id:job.id,state:job.state,completed:job.steps && job.finishedAt ? job.total : job.completed,total:job.total,
        steps:job.steps?.map(step => job.finishedAt && ['queued','running'].includes(step.state)
            ? {...step,state:'failed',error:job.reason || 'cancelled'} : {...step}),startedAt:job.startedAt,finishedAt:job.finishedAt||null,providers:job.providers,coverage:job.coverage||null,reason:job.reason||null,pending:job.pending||false,errors:job.errors||0,revision:job.revision,assessmentIncomplete:['queued','running','pending','incomplete','failed','deferred'].includes(job.state)||job.coverage?.incomplete===true||!!job.prepared.context?.model.data.local&&job.prepared.context.model.data.local.state!=='checked'||!!job.prepared.context?.model.data.rows?.some(r=>r.verdict==='unknown'||r.state!=='checked')}:null;
    async function start(input,options={}) {
        return serial(async()=>{
            // Admission precedes preparation: a rejected request must not read/hash
            // attachments, replace a job, or begin provider work. Existing jobs
            // remain eligible for deduplication even when every slot is occupied.
            if (!jobs.has(input.id)) {
                while (jobs.size >= MAX_JOBS) {
                    const terminal = [...jobs].find(([,job]) => !['queued','running'].includes(job.state));
                    if (!terminal) {
                        const deferred = {schemaVersion:1,id:null,state:'deferred',reason:'capacity',completed:0,total:0,startedAt:null,finishedAt:null,providers:{},pending:false,errors:0,revision:null,assessmentIncomplete:true};
                        await env.deferred?.(input, deferred, options);
                        return deferred;
                    }
                    jobs.delete(terminal[0]);
                }
            }
            const preparationGeneration = generation;
            const requestedAt=env.now();
            const controller=new AbortController();let preparationTimer,rejectPreparation,preparationError;
            const preparation={signal:controller.signal,assert(){
                if(preparationError)throw preparationError;
                if(controller.signal.aborted||generation!==preparationGeneration)throw Object.assign(Error('SCAN_CANCELLED'),{code:'SCAN_CANCELLED'});
                if(env.now()-requestedAt>=300000)throw Object.assign(Error('SCAN_PREPARATION_TIMEOUT'),{code:'SCAN_PREPARATION_TIMEOUT'});
            },cancel(code='SCAN_CANCELLED'){
                preparationError=Object.assign(Error(code),{code});controller.abort();rejectPreparation?.(preparationError);
            }};
            preparations.add(preparation);
            let prepared;
            try {
                const cancelled=new Promise((resolve,reject)=>{rejectPreparation=reject;});
                preparationTimer=env.setTimeout(()=>preparation.cancel('SCAN_PREPARATION_TIMEOUT'),300000);
                prepared=await Promise.race([Promise.resolve().then(()=>{preparation.assert();return env.prepare(input,options,preparation);}),cancelled]);
                preparation.assert();
            } finally {env.clearTimeout(preparationTimer);preparations.delete(preparation);}
            if (generation !== preparationGeneration) throw Object.assign(Error('SCAN_CANCELLED'),{code:'SCAN_CANCELLED'});
            if(env.now()-requestedAt>=300000)throw Error('SCAN_PREPARATION_TIMEOUT');
            const previous=jobs.get(input.id);
            if(options.retry && previous && ['queued','running'].includes(previous.state))throw Error('QUEUE_BUSY');
            if(!options.retry&&previous&&previous.fingerprint===prepared.fingerprint&&!previous.controller.signal.aborted&&(!env.valid||env.valid(previous))&&(previous.state==='running'||previous.state==='queued'||!options.manual&&!options.refresh&&previous.state==='completed'&&!prepared.pending&&env.now()-(previous.finishedAt||0)<900000))return {...snapshot(previous),attached:true};
            if(previous)previous.controller.abort();
            const job={id:env.uuid(),messageId:input.id,revision:env.uuid(),fingerprint:prepared.fingerprint,prepared,options,generation,controller:new AbortController(),startedAt:env.now(),deadline:requestedAt+300000,state:'queued',completed:0,total:0,providers:prepared.providers,coverage:prepared.coverage||null,errors:0,pending:false};
            jobs.set(input.id,job);
            if(!options.manual&&!options.refresh&&prepared.reusable){Object.assign(job,prepared.reusable,{id:job.id,revision:job.revision});await env.changed(job,snapshot(job));return snapshot(job);}
            env.admitted?.(job);
            await env.changed(job,snapshot(job));
            job.done=(async()=>{
                const timer=env.setTimeout(()=>{if(jobs.get(input.id)!==job)return;job.controller.abort();job.state='incomplete';job.reason='timeout';job.finishedAt=env.now();env.changed(job,snapshot(job)).catch(()=>{});},Math.max(0,job.deadline-env.now()));
                try {
                    await env.begin(job);assert(job);job.state='running';await env.changed(job,snapshot(job));
                    await env.run(job,assert,async()=>{if(active(job))await env.changed(job,snapshot(job));});assert(job);
                    job.state=job.errors||Object.values(job.providers).some(p=>p.state==='failed')||job.coverage?.incomplete&&Object.values(job.providers).some(p=>p.checks?.some(c=>!c.reason))?'incomplete':job.pending?'pending':job.total?'completed':'blocked';
                }catch(error){if(jobs.get(input.id)===job&&job.generation===generation){job.state=job.controller.signal.aborted?'incomplete':'failed';job.reason=job.reason||(job.controller.signal.aborted?'cancelled':error.code==='SCAN_STORAGE_FAILED'?'storage_failed':'scan_failed');}}
                finally {env.clearTimeout(timer);job.finishedAt=env.now();if(jobs.get(input.id)===job&&job.generation===generation)await env.changed(job,snapshot(job)).catch(()=>{});await env.release?.(job);}
            })();
            return snapshot(job);
        });
    }
    function invalidate(options={}){generation++;for(const preparation of preparations)preparation.cancel();for(const job of jobs.values()){job.controller.abort();env.invalidated?.(job,options);if(['running','queued'].includes(job.state)){job.state='incomplete';job.finishedAt=env.now();if(!options.silent)env.changed(job,snapshot(job)).catch(()=>{});}}if(options.clear)jobs.clear();}
    return {start,invalidate,current:job=>jobs.get(job.messageId)===job,get:id=>snapshot(jobs.get(id)),contextFor:id=>active(jobs.get(id))?jobs.get(id).prepared.context:null,revision:id=>jobs.get(id)?.revision||null,active,assert,settled:id=>jobs.get(id)?.done};
}

const ThundyScans=(()=>{
    const consentKeys = {hybridanalysis:'submitHybrid',urlscan:'submitUrlscan'};
    const keys=[...Object.values(consentKeys),'scanMode','alwaysManual','autoScanLinks','externalAnalysisConsent','privacyTier','scanningEnabledSenders','disabledProviders','ipReputationEnabled','ipReputationProvider','ipReputationApiKey',...Object.values(ThundyProviders.registry).map(p=>p.key)];
    const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))),b=>b.toString(16).padStart(2,'0')).join('');
    // A conservative local check only. Never resolve a hostname or follow a link here.
    function sensitiveLink(address) {
        try {
            const url = new URL(address);
            const host = url.hostname.toLowerCase().replace(/\.$/,'');
            if (!['http:','https:'].includes(url.protocol) || url.username || url.password ||
                !host.includes('.') || host.includes(':') || /^\d+(?:\.\d+){3}$/.test(host) ||
                /\.(localhost|local|lan|internal|intranet|home|corp|arpa)$/.test(host)) return true;
            let value = host + url.pathname + url.search + url.hash;
            for (let i=0;i<3 && value.includes('%');i++) value=decodeURIComponent(value);
            return /%[0-9a-f]{2}|@|password|passwort|passwd|reset|recover|login|log-in|anmeld|signin|sign-in|magic[-_]?link|oauth|authenticat|verif|confirm|bestätig|bestaetig|activat|aktivier|unsubscribe|abmeld|invitation|invite|token|session|signature|secret|credential|(?:^|[^a-z0-9])(?:auth|pwd|otp|pin|key|code|sig|ticket|jwt|sid|sso|api[_-]?key)(?:[^a-z0-9]|$)|[a-z0-9_-]{32,}/i.test(value);
        } catch (_) { return true; }
    }
    function hasReference(item,provider) {
        return provider === 'urlscan' ? !!item?.urlscan?.uuid :
            !!(item?.hybrid_sha256 || item?.hybrid_quick_scan_id || item?.hybrid_submission_id || item?.hybrid_job_id);
    }
    function maySubmit(settings,provider,url) {
        return settings[consentKeys[provider]] === true && !sensitiveLink(url);
    }
    function mode(settings){return ['allDisplayed','approvedSenders','manual'].includes(settings.scanMode)?settings.scanMode:settings.alwaysManual===true?'manual':'approvedSenders';}
    function commonReason(settings,message,manual){if(settings.externalAnalysisConsent!==true)return 'disabled';if(!manual&&mode(settings)==='manual')return 'manual';if(!manual&&mode(settings)==='approvedSenders'&&!(settings.scanningEnabledSenders||[]).includes(extractEmailAddress(message.author||'').toLowerCase()))return 'sender';return null;}
    async function plan(settings,message,attachments,urls,manual=false,full={},record={}){
        const providers={};const gate=commonReason(settings,message,manual);
        for(const [id,config] of Object.entries(ThundyProviders.registry)){
            const ip=settings.ipReputationProvider===id&&!!settings.ipReputationApiKey&&!!config.capabilities.ip;
            const configured=!!settings[config.key]&&(id!=='abuseipdb'||ip)||ip;
            const enabledWithKey = (id !== 'abuseipdb' && !!settings[config.key] && ThundyProviders.enabled(settings,id)) ||
                (ip && ThundyProviders.enabled(settings,id,'ip'));
            const permission=enabledWithKey ? await hasHostPermissionFor(config.origin) : false;
            const checks=[];
            const order = {strict:0,balanced:1,max:2};
            function add(kind, eligible, tier = 'strict', unavailable = 'no_resources', resourceAvailable = eligible) {
                const keyConfigured = kind === 'ip' ? ip : !!settings[config.key];
                const configuration = !ThundyProviders.enabled(settings,id,kind) ? 'provider_disabled' : !keyConfigured ? 'unconfigured' : null;
                const access = !permission ? 'permission' : (order[settings.privacyTier] ?? 0) < order[tier] ? 'policy' : null;
                const automatic = kind === 'url' && !manual && !settings.autoScanLinks && settings[consentKeys[id]] !== true ? 'links_disabled' : null;
                const resource = eligible ? null : unavailable;
                const reason = configuration || gate || access || automatic || resource;
                const manualReason = ['manual','sender','links_disabled'].includes(reason) ? access || resource : null;
                checks.push({kind,resourceAvailable,reason,...(manualReason ? {manualReason} : {})});
            }
            for(const [kind,supported] of Object.entries(config.scanKinds||{})) {
                if (!supported) continue;
                if (kind === 'url') {
                    const hasReport = record?.links?.some(link => urls.includes(link.url) &&
                        (id === 'urlscan' ? !!link.urlscan?.uuid : !!(link.hybrid_sha256 || link.hybrid_quick_scan_id || link.hybrid_submission_id || link.hybrid_job_id)));
                    add(kind, hasReport || urls.some(url=>maySubmit(settings,id,url)), 'max', urls.length ? 'transfer_approval' : 'no_resources', urls.length > 0);
                } else {
                    add(kind, kind==='hash'?attachments.length>0:kind==='ip'?extractPublicIPs(full.headers?.received||[]).length>0:urls.length>0);
                }
            }
            if(config.capabilities.ip&&ip&&!checks.some(c=>c.kind==='ip'))add('ip',extractPublicIPs(full.headers?.received||[]).length>0);
            providers[id]={configured,checks,state:'not_started'};
        }
        return providers;
    }
    function bound(job,ctx){return {messageId:job.messageId,queueRefs:ctx?.queueRefs,queueTarget:ctx?.queueTarget,queueManual:job.options.retryManual,queueBackground:!job.options.manual,queueRetry:job.options.retry?.id,queueKindExpected:job.options.retry?.kind,queueRisk:ctx?.queueRisk,diagnosticRun:job.prepared.diagnosticRun,signal:job.controller.signal,guard:()=>coordinator.assert(job),event:event=>{if(coordinator.active(job)){if(event.phase==='finish'&&event.state==='failed'&&job.providers[event.provider]){job.providers[event.provider].state='failed';job.providers[event.provider].error=(event.httpStatus===429||event.errorCode==='rate_limited')?'rate_limited':'provider_error';}if(typeof ThundyApiDiagnostics!=='undefined'&&['finish','assessment','cache'].includes(event.phase))ThundyApiDiagnostics.event(job.prepared.diagnosticRun,event.phase==='cache'?'cache':'assessment',event);ctx?.event?.({...event,journalRun:job.id});job.prepared.context.schedule();}},cached:(...args)=>{if(coordinator.active(job))ctx?.cached?.(...args);}};}
    async function record(job, edit, terminal = false) {
        if (!terminal) coordinator.assert(job);
        const {key, context, diagnosticRun} = job.prepared;
        try {
            await updateStore(await getSharedDB(), 'hybridanalysis', key, old => {
                if (!terminal) coordinator.assert(job);
                else if (!coordinator.current(job) || context.disposed) throw Error('SCAN_CANCELLED');
                const value = edit(old || {messageHeader:key});
                value.updatedAt = Date.now();
                return value;
            }, {preserveReports:true, reportScope:occurrenceMetadataKey(getAnalysisRuntimeId(),job.messageId)});
        } catch (error) {
            if (!terminal) coordinator.assert(job);
            if (typeof ThundyApiDiagnostics !== 'undefined') ThundyApiDiagnostics.event(diagnosticRun,'persistence',{state:'failed',reason:'storage_failed'});
            throw Object.assign(Error('Scan storage failed',{cause:error}), {code:'SCAN_STORAGE_FAILED'});
        }
        if (typeof ThundyApiDiagnostics !== 'undefined') ThundyApiDiagnostics.event(diagnosticRun,'persistence',{state:'complete'});
        if (!terminal) coordinator.assert(job);
    }
    const hybridReference = item => JSON.stringify([item?.hybrid_quick_scan_id,item?.hybrid_submission_id,item?.hybrid_job_id]);
    function mergeAssessment(job, previous, patch) {
        if (!patch.assessment) return patch;
        const sameScan = previous.assessmentScanId === job.id || job.options.refresh ||
            (previous.state === 'UPLOADED' && patch.hybrid_submission_id === undefined);
        const assessment = sameScan ? ThundyProviderResults.merge(previous.assessment,patch.assessment) : patch.assessment;
        return {...patch,assessment,assessmentScanId:job.id};
    }
    async function attachment(job, item, patch, expected) {
        await record(job, old => {
            const values = [...(old.attachments || [])];
            const index = values.findIndex(saved => saved.partName === item.partName);
            const digest = job.prepared.hashes[item.partName];
            const previous = values[index]?.hybrid_sha256 === digest ? values[index] : {};
            if (expected !== undefined && hybridReference(previous) !== expected) return old;
            const value = {...previous,partName:item.partName,attachment_name:item.name,hybrid_sha256:digest,
                created:previous.created || new Date().toISOString(),...mergeAssessment(job,previous,patch)};
            if (patch.virustotal_stats) {
                const observedAt = typeof ThundyAnalysis !== 'undefined'
                    ? ThundyAnalysis.cacheTime('virustotal','hash',digest) : null;
                value.virustotalObservedAt = observedAt === null ? null : new Date(observedAt).toISOString();
                if (job.prepared.contentProof) value.messageContentProof = job.prepared.contentProof;
                else delete value.messageContentProof;
            }
            if (index < 0) values.push(value); else values[index] = value;
            return {...old,attachments:values};
        });
        job.revision = crypto.randomUUID();
        scheduleRisk(job);
    }
    async function link(job, url, patch, expected) {
        await record(job, old => {
            const values = [...(old.links || [])];
            const index = values.findIndex(saved => saved.url === url);
            const previous = values[index] || {};
            if (expected && (hybridReference(previous) !== hybridReference(expected) || previous.hybrid_sha256 !== expected.hybrid_sha256)) return old;
            if (patch.urlscan && previous.urlscan?.uuid !== patch.urlscan.uuid) return old;
            const changes = mergeAssessment(job,previous,patch);
            if (changes.urlscan) changes.urlscan = ThundyProviderResults.urlscanRecord(changes.urlscan,previous.urlscan,Date.now());
            if (changes.assessment) {
                const statuses = {malicious:'MALICIOUS',suspicious:'SUSPICIOUS',none:'CLEAN',unknown:'UNKNOWN'};
                changes.hybrid_verdict = {status:statuses[changes.assessment.verdict],observedAt:Date.now(),completion:changes.assessment.completion,assessment:ThundyProviderResults.project(changes.assessment),detections:ThundyProviderResults.hybridDetections(changes.report || previous.report)};
            }
            const value = {...previous,url,created:index < 0 ? new Date().toISOString() : previous.created,...changes};
            if (index < 0) values.push(value); else values[index] = value;
            return {...old,links:values};
        });
        job.revision = crypto.randomUUID();
        scheduleRisk(job);
    }
    function pending(job,resource,value){job.pendingResources ||= new Set();if(value)job.pendingResources.add(resource);else job.pendingResources.delete(resource);job.pending=job.pendingResources.size>0;}
    async function updateRisk(job){
        coordinator.assert(job);const p=job.prepared,text=extractTextFromParts(p.full.parts||p.full),assessment=typeof beginLocalAssessment==='function'?beginLocalAssessment(p.message.id):null;
        const risk=await collectThreatEvaluationOptions({message:p.message,fullMessage:p.full,filteredUrls:p.urls,messageText:text,allowExternal:false});coordinator.assert(job);
        risk.urlhausDomains=job.domains||[];risk.maliciousIps=job.ips||[];const threat=calculateThreatScore(p.message.author,p.localUrls||p.urls,risk);threat.coverage=localContentCoverage(p.full);if(assessment)threat.assessment={...assessment,observedAt:Date.now()};if(recordLocalCoverage(p.context,threat.coverage,threat)===false)return;
        for(const tab of p.context.tabs){const current=await getFirstDisplayedMessage(tab);coordinator.assert(job);if(current?.id===p.message.id)await injectThreatBanner(tab,threat);}
    }
    function scheduleRisk(job){if(job.riskTimer)return;job.riskTimer=setTimeout(()=>{job.riskTimer=null;if(coordinator.active(job))updateRisk(job).catch(()=>{});},300);}
    async function hybridReport(job,item,ctx,save,fresh=false){
        const initial=ThundyProviderResults.evaluate('hybridanalysis',item.report);
        if(!fresh&&item.assessment?.assessmentVersion===1)ctx?.event?.({...ThundyProviderResults.stored('hybridanalysis',item),provider:'hybridanalysis',scope:'report',phase:'cache',observedAt:Number.isFinite(Date.parse(item.report_fetched_at))?Date.parse(item.report_fetched_at):null});
        if(fresh&&initial.completion==='complete' && (!item.url || initial.verdict!=='none' || ThundyProviderResults.hybridCompletionConfirmed(item.report))){
            await save({state:'KNOWN',assessment:initial});
            return false;
        }
        const until=Math.min(job.deadline,Date.now()+30000);
        while(Date.now()<until){
            coordinator.assert(job);const sha=item.hybrid_sha256,id=item.hybrid_quick_scan_id||item.hybrid_submission_id||item.hybrid_job_id;
            const validId=/^[A-Za-z0-9_-]{1,128}$/.test(id||'')&&!['N/A','MANUAL_CHECK','PENDING_UPLOAD'].includes(id);
            if(!/^[a-f0-9]{64}$/i.test(sha||'')&&!validId)throw Error('no_result');
            let url=/^[a-f0-9]{64}$/i.test(sha||'')?'https://hybrid-analysis.com/api/v2/overview/'+sha:'https://hybrid-analysis.com/api/v2/quick-scan/'+encodeURIComponent(id);
            const responseContext={...ctx,queueKind:'report',...(item.url?{scopeOverride:"report"}:{}),validateResponse:data=>{const reports=Array.isArray(data)?data:[data];if(sha&&reports.some(r=>typeof r?.sha256==='string'&&r.sha256.toLowerCase()!==sha.toLowerCase()))throw Object.assign(Error('RESOURCE_MISMATCH'),{code:'RESOURCE_MISMATCH'});}};
            let response=await apiGateway.fetchWithTimeout(url,{...getHybridAnalysisOptions('GET'),analysisContext:responseContext});
            if(response.status===404&&validId)response=await apiGateway.fetchWithTimeout('https://hybrid-analysis.com/api/v2/quick-scan/'+encodeURIComponent(id),{...getHybridAnalysisOptions('GET'),analysisContext:responseContext});
            coordinator.assert(job);
            if([401,403,429].includes(response.status))throw Object.assign(Error(response.status===429?'rate_limited':'invalid_key'),{code:response.status===429?'rate_limited':'invalid_key'});
            if(response.status===200){
                const data=await response.json();
                if(sha&&typeof data?.sha256==='string'&&data.sha256.toLowerCase()!==sha.toLowerCase())throw Error('resource_mismatch');
                const report=quickScanReport(data)||data,assessment=ThundyProviderResults.evaluate('hybridanalysis',report);
                if (item.url && assessment.verdict==='none' && !ThundyProviderResults.hybridCompletionConfirmed(report) &&
                    !Array.isArray(report) && !report.verdict && assessment.completion==='complete') {
                    assessment.completion='unknown';
                    assessment.state='incomplete';
                    assessment.verdict='unknown';
                }
                const partial=assessment.completion==='unknown' &&
                    Object.keys(ThundyProviderResults.scannerIssues(report)).length>0;
                // A finished report with missing scanner results can still be
                // inspected and manually refreshed. It is not a running URL job.
                const settled=assessment.completion==='complete' || (item.url && partial);
                await save({report,assessment,report_fetched_at:new Date().toISOString(),state:settled?'KNOWN':'UPLOADED'});
                if (settled) {
                    ctx?.event?.({...assessment,provider:'hybridanalysis',scope:item.url?'url':'file',
                        phase:'assessment',observedAt:Date.now()});
                    if (partial) job.errors++;
                    return false;
                }
                if(assessment.completion==='failed')throw Error(assessment.errorCode||'provider_error');
                if (partial) {
                    job.errors++;
                    return true;
                }
            }else if(response.status!==404)throw Error('provider_error');
            const durationMs = Math.min(2000,Math.max(0,until-Date.now()));
            ctx?.event?.({phase:'wait',provider:'hybridanalysis',scope:'report',durationMs});
            await apiGateway.pause(durationMs,job.controller.signal);
        }
        return true;
    }
    async function submitLink(job,provider,url,queueReport) {
        const p=job.prepared, config=ThundyProviders.registry[provider];
        const lock=JSON.stringify([p.key,'link',url,provider]);
        const ctx=bound(job,await p.context.forLinks([url]));
        if (activeProviderTransfers.has(lock)) throw Error('transfer_active');
        activeProviderTransfers.add(lock);
        let attempt;
        const authorize = body => async (address,options) => {
            coordinator.assert(job);
            const message=job.options.retry ? await browser.messages.get(job.messageId) : await getFirstDisplayedMessage(job.options.tabId,{throwOnError:true});
            if (message?.id!==job.messageId || resolveMessageStorageKey(message)!==p.key ||
                !messageUrlInventory(await getAnalysisFull(job.messageId)).includes(url) ||
                address!==transferEndpoints[provider].link || options.body!==body ||
                (provider==='urlscan' ? JSON.parse(body).url : body.get('url'))!==url) throw Error('MESSAGE_CONTEXT_CHANGED');
            const targetHash=await get_sha256_hash(new TextEncoder().encode(url));
            const settings=await browser.storage.local.get(keys);
            if (!maySubmit(settings,provider,url) || commonReason(settings,message,job.options.manual) ||
                settings.privacyTier!=='max' || !ThundyProviders.enabled(settings,provider) ||
                !settings[config.key] || new Headers(options.headers).get(config.header)!==settings[config.key]) throw Error('TRANSFER_APPROVAL_REQUIRED');
            // Persist the attempt before POST. An interrupted submission must not silently repeat.
            let reserved=false;
            await record(job,old=>{
                const items=old.links?.filter(item=>item.url===url);
                if (items?.length!==1 || hasReference(items[0],provider) || items[0].autoAttempts?.[provider] ||
                    old.pendingLinkReviewTransfers?.[targetHash]?.provider===provider) return old;
                attempt=crypto.randomUUID();
                items[0].autoAttempts={...items[0].autoAttempts,[provider]:attempt};
                reserved=true;
                return old;
            });
            if (!reserved) throw Error('transfer_unconfirmed');
            coordinator.assert(job);
        };
        try {
            coordinator.assert(job);
            const ref=provider+':url:'+url;
            if (provider==='urlscan') {
                const receipt=await checkUrlscanIo(url,p.settings.urlscanApikey,{...ctx,
                    submitted:uuid=>persistUrlscanLinkResult(p.message,url,{status:'SUBMITTED',uuid},true)},authorize);
                if (!receipt?.uuid) throw Object.assign(Error(receipt?.errorCode || 'no_result'),{httpStatus:receipt?.httpStatus});
                pending(job,ref,true);
                // Release the submission lane while this report is being generated.
                const submittedAt=Date.now();
                queueReport(async()=>{
                    const result=await pollUrlscanIoResult(receipt.uuid,p.settings.urlscanApikey,ctx,{fresh:true,submittedAt,requestedUrl:url});
                    const value={...result,uuid:receipt.uuid};
                    await link(job,url,{urlscan:value});
                    pending(job,ref,ThundyProviderResults.urlscanPending(value));
                    if (value.status==='ERROR') throw Error(value.errorCode || 'provider_error');
                });
            } else {
                const data=await handleUrlScan(url,p.key,{...ctx,messageId:job.messageId},authorize);
                const accepted={url,hybrid_quick_scan_id:typeof data.id==='string'?data.id:null,
                    hybrid_submission_id:data.submission_id||data.id,hybrid_job_id:data.job_id||data.reports?.[0]||data.id,
                    hybrid_sha256:/^[a-f0-9]{64}$/i.test(data.sha256||'')?data.sha256.toLowerCase():null,report:quickScanReport(data)};
                pending(job,ref,true);
                pending(job,ref,await hybridReport(job,accepted,ctx,patch=>link(job,url,patch,accepted),true));
            }
        } catch (error) {
            // A definite refusal can be retried on a later scan. An ambiguous
            // network failure keeps the durable marker until explicit review.
            if (attempt && [400,401,403,429].includes(error.httpStatus)) {
                await record(job,old=>{
                    const item=old.links?.find(value=>value.url===url);
                    if (item?.autoAttempts?.[provider]===attempt) delete item.autoAttempts[provider];
                    return old;
                });
            }
            throw error;
        } finally { activeProviderTransfers.delete(lock); }
    }
    async function tasks(job){
        const p=job.prepared,list=[],s=p.settings;
        // Only opaque resource references belong in job metadata. A report continues
        // its submission, while one domain lookup can complete several links.
        const refs = new Map(p.urls.map((url,i)=>[url,p.context.linkResource?.(url) || 'link:'+i]));
        const steps = new Map();
        const add=(provider,kind,resources,run)=>{
            if (job.options.retry && (job.options.retry.provider!==provider || !resources.includes(job.options.retry.refs[0])))return;
            if (!p.providers[provider]?.checks.some(c=>c.kind===kind&&!c.reason)) return;
            const assigned=[];
            for (const resource of resources) {
                const key=provider+':'+resource;
                if (steps.has(key)) continue;
                const step={provider,resource,kind,state:'queued'};
                steps.set(key,step);
                assigned.push(step);
            }
            if (assigned.length) list.push({provider,run,steps:assigned});
        };
        for(const item of p.attachments){
            const digest=p.hashes[item.partName];if(!digest)continue;
            if(ThundyProviders.registry.virustotal)add('virustotal','hash',['attachment:'+item.partName],async()=>{const ctx=bound(job,p.context.forAttachment(item.partName,item.name,digest));const stats=await checkVirusTotal(digest,s.virustotalApikey,ctx);coordinator.assert(job);if(!stats)throw Error('no_result');await attachment(job,item,{virustotal_stats:stats});});
            if(ThundyProviders.registry.hybridanalysis)add('hybridanalysis','hash',['attachment:'+item.partName],async()=>{
                const ctx=bound(job,p.context.forAttachment(item.partName,item.name,digest));const stored=p.record?.attachments?.find(a=>a.partName===item.partName&&a.hybrid_sha256===digest);
                const save=patch=>attachment(job,item,patch,hybridReference(stored));
                if((job.options.refresh||stored?.state==='UPLOADED')&&stored){const ref='ha:attachment:'+item.partName;pending(job,ref,true);pending(job,ref,await hybridReport(job,stored,ctx,save));return;}
                const result=await check_hybrid_analysis_for_attachment(digest,item,null,null,null,ctx);coordinator.assert(job);
                const h=result.hybrid_data;
                const accepted={hybrid_sha256:digest,hybrid_quick_scan_id:h.quick_scan_id||null,hybrid_submission_id:h.submission_id,hybrid_job_id:h.job_id,report:result.report||null};
                await save({...accepted,state:h.state,...(result.report?{assessment:ThundyProviderResults.evaluate('hybridanalysis',result.report)}:{}),report_fetched_at:result.report?new Date().toISOString():null});
                if(h.state==='UPLOADED'||h.state==='KNOWN'&&ThundyProviderResults.evaluate('hybridanalysis',result.report).completion!=='complete'){const ref='ha:attachment:'+item.partName;pending(job,ref,true);pending(job,ref,await hybridReport(job,accepted,ctx,patch=>attachment(job,item,patch,hybridReference(accepted)),true));}
            });
        }
        for(const url of p.urls){
            const previousLink = p.record?.links?.find(link => link.url === url);
            for (const provider of Object.keys(consentKeys)) {
                if (!job.options.refresh && !hasReference(previousLink,provider) && maySubmit(s,provider,url)) {
                    add(provider,'url',[refs.get(url)],async queueReport=>{
                        if (previousLink?.autoAttempts?.[provider]) throw Error('transfer_unconfirmed');
                        await submitLink(job,provider,url,queueReport);
                    });
                }
            }
            if (ThundyProviders.registry.hybridanalysis && (previousLink?.hybrid_sha256 || previousLink?.hybrid_quick_scan_id ||
                previousLink?.hybrid_submission_id || previousLink?.hybrid_job_id) &&
                (job.options.manual || job.options.retry || previousLink.state === 'UPLOADED')) add('hybridanalysis','url',[refs.get(url)],async()=>{
                const ctx=bound(job,await p.context.forLinks([url]));const previous=p.record?.links?.find(l=>l.url===url);const save=patch=>link(job,url,patch,previous);
                if((job.options.manual||job.options.retry||previous?.state==='UPLOADED')&&(previous?.hybrid_sha256||previous?.hybrid_quick_scan_id||previous?.hybrid_submission_id||previous?.hybrid_job_id)){const ref='ha:url:'+url;pending(job,ref,true);pending(job,ref,await hybridReport(job,previous,ctx,save));}
            });
            if (ThundyProviders.registry.urlscan && previousLink?.urlscan?.uuid &&
                (job.options.manual || job.options.retry || previousLink.urlscan.terminal === true || ThundyProviderResults.urlscanPending(previousLink.urlscan))) add('urlscan','url',[refs.get(url)],async()=>{
                const ctx=bound(job,await p.context.forLinks([url]));const previous=p.record?.links?.find(l=>l.url===url)?.urlscan;
                let result;const ref='urlscan:'+url;
                if(previous?.uuid&&(previous.terminal===true||previous.errorCode==='result_gone')){ctx.event({provider:'urlscan',scope:'report',phase:'cache',state:'failed',verdict:previous.assessment?.verdict||'unknown',...ThundyProviderResults.project(previous.assessment),errorCode:'result_gone',errorDetails:msg('urlscanResultGone')});throw Object.assign(Error('result_gone'),{code:'result_gone'});}
                if(previous?.uuid&&(job.options.manual||job.options.retry||ThundyProviderResults.urlscanPending(previous))){if(previous.assessment?.assessmentVersion===1)ctx.event({...ThundyProviderResults.stored('urlscan',previous),provider:'urlscan',scope:'report',phase:'cache',observedAt:previous.observedAt||null});pending(job,ref,true);result={...await pollUrlscanIoResult(previous.uuid,s.urlscanApikey,ctx,{requestedUrl:url}),uuid:previous.uuid};}
                else return;
                coordinator.assert(job);if(!result)throw Error('no_result');
                await link(job,url,{urlscan:{...result,observedAt:Date.now()}});
                pending(job,ref,ThundyProviderResults.urlscanPending(result));
                if(result.status==='ERROR')throw Object.assign(Error(result.errorCode||'provider_error'),{code:result.errorCode||'provider_error'});
            });
        }
        const domains=new Set(p.urls.map(url=>new URL(url).hostname));
        for(const domain of domains)if(ThundyProviders.registry.urlhaus){
            const links=p.urls.filter(url=>new URL(url).hostname===domain);
            add('urlhaus','domain',links.map(url=>refs.get(url)),async()=>{
                const ctx=bound(job,await p.context.forLinks(links));
                const value=await checkURLhaus(domain,s.urlhausApikey,ctx);
                if(value===null)throw Error('no_result');
                if(value)job.domains.push(domain);
            });
        }
        if(s.ipReputationProvider&&ThundyProviders.registry[s.ipReputationProvider])add(s.ipReputationProvider,'ip',['message'],async()=>{job.ips=await checkIPReputation(p.full.headers?.received||[],bound(job,p.context),job.options.ipTarget);});
        job.steps=Array.from(steps.values());
        return list;
    }
    const lanes=new Map();
    async function lane(provider,fn){if(provider!=='urlscan')return fn();const old=lanes.get(provider)||Promise.resolve();const next=old.catch(()=>{}).then(fn);lanes.set(provider,next);try{return await next;}finally{if(lanes.get(provider)===next)lanes.delete(provider);}}
    const coordinator=createScanCoordinator({valid:job=>!job.prepared.context.disposed,now:()=>Date.now(),uuid:()=>crypto.randomUUID(),setTimeout:(fn,ms)=>setTimeout(fn,ms),clearTimeout:id=>clearTimeout(id),
        admitted(job) { job.prepared.context.scanJobOwner=job.id; },
        invalidated(job,options) { if(options.clear){delete job.prepared.context.scanJobOwner;job.prepared.context.dispose?.();} },
        async release(job) {
            const context=job.prepared.context;
            if(context.scanJobOwner!==job.id)return;
            delete context.scanJobOwner;
            if(!context.disposed && context.isCached && !context.isCached()) {
                await context.flush().catch(()=>{});
                if(!context.scanJobOwner && !context.isCached())context.dispose();
            }
        },
        async deferred(message, summary, options) {
            const context = await getMessageAnalysisContext(message, options.tabId);
            context.scanJob = {...summary, manualAllowed:mayTransmitExternally()};
            if(typeof ThundyApiDiagnostics!=='undefined'){const id=await ThundyApiDiagnostics.beginRun(options.manual?'manual':'automatic');context.diagnosticRun=id;ThundyApiDiagnostics.event(id,'precondition',{state:'blocked',reason:'capacity'});ThundyApiDiagnostics.endRun(id,'blocked');}
            context.schedule();
        },
        async prepare(message,options,preparation){
            const guard=()=>preparation?.assert();guard();
            const diagnosticRun=typeof ThundyApiDiagnostics!=='undefined'?await ThundyApiDiagnostics.beginRun(options.manual?'manual':'automatic'):null;
            try{
            if(typeof settingsReady!=='undefined')await settingsReady;guard();await loadSettings();guard();const settings=await browser.storage.local.get(keys);guard();
            let full = options.full, attachments = options.attachments;
            if (!full) {
                try { full = await readFullForAnalysis(message); }
                catch (_) { throw typedError('SCAN_MESSAGE_READ',msg('scanFailure_message_read')); }
            }
            if(!attachments)try{attachments=await browser.messages.listAttachments(message.id);}catch(_){attachments=[];full={...full,thundyInputStatus:'incomplete',thundyInventoryIncomplete:true};}
            guard();
            const localUrls=typeof messageUrlInventory==='function'?messageUrlInventory(full):extractUrls(extractTextFromParts(full.parts||full));
            const allUrls=[...new Set(filterUrls(localUrls))];
            const coverage={schemaVersion:1,inventoryIncomplete:full.thundyInventoryIncomplete===true,
                attachments:{total:attachments.length,selected:Math.min(100,attachments.length),prepared:0,readFailed:0,sizeLimited:0,omitted:Math.max(0,attachments.length-100)},
                urls:{total:allUrls.length,selected:Math.min(100,allUrls.length),omitted:Math.max(0,allUrls.length-100)},incomplete:false};
            attachments=attachments.slice(0,100);
            const urls=allUrls.slice(0,100);
            const key=resolveMessageStorageKey(message);const context=await getMessageAnalysisContext(message,options.tabId,{fullMessage:full,attachments});
            context.diagnosticRun=diagnosticRun;
            const check=()=>{guard();if(context.disposed)throw Object.assign(Error('SCAN_CANCELLED'),{code:'SCAN_CANCELLED'});};check();
            const preparationDeadline=Date.now()+300000;
            const hashes={};for(const item of attachments){
                check();if(Date.now()>=preparationDeadline)throw Error('SCAN_PREPARATION_TIMEOUT');
                if(item.size>25*1024*1024){coverage.attachments.sizeLimited++;continue;}
                try{
                    const file=await browser.messages.getAttachmentFile(message.id,item.partName);check();
                    if(file.size>25*1024*1024){coverage.attachments.sizeLimited++;continue;}
                    const bytes=await file.arrayBuffer();check();
                    const digest=await get_sha256_hash(bytes);check();
                    if(typeof digest!=='string'||!/^[a-f0-9]{64}$/i.test(digest))throw Error('INVALID_HASH');
                    context.forAttachment(item.partName,item.name,digest);hashes[item.partName]=digest;coverage.attachments.prepared++;
                }catch(_){check();coverage.attachments.readFailed++;}
            }
            check();
            coverage.incomplete=coverage.inventoryIncomplete||coverage.attachments.readFailed>0||coverage.attachments.sizeLimited>0||coverage.attachments.omitted>0||coverage.urls.omitted>0;
            let record;
            try { record = await getFromStore(await getSharedDB(),'hybridanalysis',key,{reportScope:occurrenceMetadataKey(getAnalysisRuntimeId(),message.id)}); }
            catch (_) { throw typedError('SCAN_STORAGE_FAILED',msg('scanFailure_storage')); }
            check();
            const analyzableAttachments = attachments.filter(item => Object.hasOwn(hashes, item.partName));
            const providers=await plan(settings,message,analyzableAttachments,urls,options.manual,full,record);check();
            if(typeof ThundyQueueWorker!=='undefined'&&!options.retry)
                await ThundyQueueWorker.preconditions(message,providers);
            if(options.retry){
                const row=options.retry;
                const ref=row.refs[0];
                const kind=ref.startsWith('attachment:')?'hash':ref==='message'?'ip':row.provider==='urlhaus'?'domain':'url';
                const checkItem=providers[row.provider]?.checks.find(item=>item.kind===kind);
                if(!checkItem||checkItem.reason)throw Error('QUEUE_POLICY');
                for(const url of urls)context.linkResource?.(url);
                let ipTarget;
                if(ref==='message'){
                    for(const ip of extractPublicIPs(full.headers?.received||[]).slice(0,20)){
                        if(await ThundyQueue.digest([ip])===row.target){ipTarget=ip;break;}
                    }
                    if(!ipTarget)throw Error('QUEUE_SOURCE');
                    options.ipTarget=ipTarget;
                }
                const target=ref.startsWith('attachment:')?[ref,hashes[ref.slice(11)]]:
                    ref==='message'?[ipTarget]:row.refs.map(r=>context.linkTarget(r));
                if(await ThundyQueue.digest(target)!==row.target){
                    const saved=record?.links?.find(l=>l.url===target[0]);
                    if(row.kind!=='report'||!saved?.hybrid_sha256||await ThundyQueue.digest([saved.hybrid_sha256])!==row.target)throw Error('QUEUE_SOURCE');
                }
                for(const [provider,value] of Object.entries(providers))
                    value.checks=value.checks.filter(c=>provider===row.provider&&c.kind===kind);
            }
            const checksAttachmentReputation = providers.virustotal?.checks.some(check => check.kind === 'hash' && !check.reason);
            const contentProof = checksAttachmentReputation && typeof attachmentMessageContentProof === 'function'
                ? await attachmentMessageContentProof(message) : null;
            check();
            if(typeof ThundyApiDiagnostics!=='undefined')for(const [provider,plan] of Object.entries(providers))for(const item of plan.checks)ThundyApiDiagnostics.event(diagnosticRun,'precondition',{provider,state:item.reason?'blocked':'complete',reason:item.reason});
            const fingerprint=await hash({assessmentVersion:2,retry:options.retry?.id,messageId:message.id,full,hashes,coverage,settings:Object.fromEntries(Object.entries(settings).sort(([a],[b])=>a.localeCompare(b))),providers});
            check();
            const {scanJobMeta:meta}=readOccurrenceMetadata(record,getAnalysisRuntimeId(),message.id);
            const same=meta?.fingerprint===fingerprint;
            const pending=record?.links?.some(l=>urls.includes(l.url)&&(l.state==='UPLOADED'||ThundyProviderResults.urlscanPending(l.urlscan)))||record?.attachments?.some(a=>hashes[a.partName]===a.hybrid_sha256&&a.state==='UPLOADED');
            const reusable=same&&!pending&&meta.state==='completed'&&Date.now()-meta.finishedAt<900000?{...meta,providers,pending:false}:!options.manual&&pending&&!Object.values(providers).some(p=>p.checks.some(c=>!c.reason))?{state:meta?.errors?'incomplete':'pending',errors:meta?.errors||0,providers,pending:true,finishedAt:Date.now(),total:meta?.total||0,completed:meta?.completed||0}:null;
            return {diagnosticRun,reusable:options.retry?null:reusable,pending:!!pending,message:{...message,headerMessageId:key},settings,full,attachments,urls,localUrls,key,context,hashes,record,fingerprint,providers,coverage,contentProof};
            }catch(error){if(typeof ThundyApiDiagnostics!=='undefined'){const cancelled=error?.code==='SCAN_CANCELLED'||error?.message==='SCAN_CANCELLED';ThundyApiDiagnostics.event(diagnosticRun,cancelled?'cancelled':'precondition',{state:'failed',reason:cancelled?'cancelled':error?.message==='SCAN_PREPARATION_TIMEOUT'?'timeout':'preparation_failed'});ThundyApiDiagnostics.endRun(diagnosticRun,'failed');}throw error;}
        },
        async begin(job){if(job.options.retry)return;const p=job.prepared;if(!Object.values(p.providers).some(v=>v.checks.some(c=>!c.reason)))return;
            let sessionOnly = p.context.sourceSessionOnly === true;
            try {
                await record(job, old => {
                    const snapshots = old.analysisSourceSnapshots || {};
                    if (typeof snapshots !== 'object' || Array.isArray(snapshots)) throw Error('Invalid source archive');
                    if (sessionOnly || Object.keys(snapshots).length >= 64) {
                        sessionOnly = true;
                        return old;
                    }
                    if (!p.context.model.data.rows.length) return old;
                    const id = crypto.randomUUID();
                    if (Object.hasOwn(snapshots,id)) throw Error('Source snapshot identifier collision');
                    const accumulated = {...snapshots,[id]:{savedAt:Date.now(),snapshot:JSON.parse(JSON.stringify(p.context.model.data))}};
                    if (new TextEncoder().encode(JSON.stringify(accumulated)).length > 1024*1024) {
                        sessionOnly = true;
                        return old;
                    }
                    return {...old,analysisSourceSnapshots:accumulated};
                });
            } catch (error) {
                coordinator.assert(job);
                throw Object.assign(Error('Source storage failed', {cause:error}), {code:'SCAN_STORAGE_FAILED'});
            }
            p.context.sourceSessionOnly = sessionOnly;
            await p.context.flush();
            if (p.context.persistenceFailed && !p.context.sourceSessionOnly) {
                throw Object.assign(Error('Source storage failed'), {code:'SCAN_STORAGE_FAILED'});
            }
            // Updating accepted reports cannot resolve another service's rejected
            // submission. Keep its failure visible until a new explicit check.
            p.context.model.data.rows = job.options.refresh ? p.context.model.data.rows.filter(row =>
                row.scope === 'url' && row.state === 'failed' &&
                ['hybridanalysis','urlscan'].includes(row.provider) &&
                !job.providers[row.provider]?.checks.some(check=>check.kind === 'url' && !check.reason)) : [];
            p.context.scanRunId=job.id;
        },
        async run(job,assert,changed){
            const p=job.prepared;job.domains=[];job.ips=[];if(p.full.thundyInventoryIncomplete)job.errors++;
            if(job.options.manual&&!job.options.refresh&&!job.options.retry){vtCache.clear();urlhausCache.clear();ipReputationCache.clear();}
            await indexedDB_save_links_to_db(p.message,p.urls);assert(job);
            const work=await tasks(job);
            if(job.options.retry&&!work.length)throw Error('QUEUE_SOURCE');
            job.total=job.steps.length;
            await changed();
            let index=0;
            async function worker(){
                while(index<work.length){
                    assert(job);
                    const task=work[index++];
                    await lane(task.provider,async()=>{
                        assert(job);
                        const state=job.providers[task.provider];
                        if(state.state!=='failed')state.state='running';
                        for(const step of task.steps)step.state='running';
                        await changed();
                        let report, failure;
                        try{
                            await task.run(run=>{report=run;});
                            assert(job);
                            if(report)work.push({...task,run:report});
                            else if(state.state!=='failed')state.state='checked';
                        }catch(error){
                            assert(job);
                            job.errors++;
                            if(error.code==='SCAN_STORAGE_FAILED')job.reason='storage_failed';
                            state.state='failed';
                            const code=error.code||error.message;
                            failure=['rate_limited','invalid_key','no_result','result_gone','timeout'].includes(code)?code:'provider_error';
                            if(state.error!=='rate_limited')state.error=failure;
                        }
                        if(!report || failure){
                            for(const step of task.steps){
                                step.state=failure?'failed':'checked';
                                if(failure)step.error=failure;
                            }
                            job.completed+=task.steps.length;
                            await changed();
                        }
                    });
                }
            }
            await Promise.all(Array.from({length:Math.min(4,work.length)},worker));
            assert(job);
            if(job.options.retry){await p.context.flush();return;}
            if(job.domains.length||job.ips.length)await record(job,old=>
                updateOccurrenceMetadata(old,getAnalysisRuntimeId(),p.message.id,{threatIntel:{urlhausDomains:job.domains,maliciousIps:job.ips,observedAt:Date.now()}}))
                .catch(()=>coordinator.assert(job));
            assert(job);
            if(job.riskTimer){clearTimeout(job.riskTimer);job.riskTimer=null;}await updateRisk(job);
        },
        async changed(job,summary){if(!coordinator.current(job))return;if(job.options.retry){job.prepared.context.schedule();return;}const p=job.prepared;if(typeof ThundyApiDiagnostics!=='undefined'){ThundyApiDiagnostics.event(p.diagnosticRun,'assessment',{state:summary.state==='completed'?'complete':summary.state==='queued'?'running':summary.state,reason:summary.reason});ThundyApiDiagnostics.endRun(p.diagnosticRun,['completed','blocked','incomplete','failed'].includes(summary.state)?summary.state==='completed'?'complete':summary.state:'running');}p.context.scanJob={...summary,migration:!p.settings.scanMode,manualAllowed:p.settings.externalAnalysisConsent===true};
            if(!p.context.disposed){p.context.schedule();await record(job,old=>
                updateOccurrenceMetadata(old,getAnalysisRuntimeId(),p.message.id,{scanJobMeta:{...summary,fingerprint:job.fingerprint}}),!['queued','running'].includes(summary.state)).catch(()=>{});}
        }
    });
    async function display(tab,message){
        if(typeof settingsReady!=='undefined')await settingsReady;
        await bindDisplayedAnalysisMessage(tab.id,message.id);
        await injectTimeOfClickProtection(tab.id,[],message.id);
        let full;
        try{full=await readFullForAnalysis(message);}catch(_){const context=await getMessageAnalysisContext(message,tab.id,{fullMessage:null});context.scanJob={state:'failed',reason:'message_read',manualAllowed:mayTransmitExternally()};await context.flush();return;}
        let attachments;try{attachments=await browser.messages.listAttachments(message.id);}catch(_){attachments=[];full={...full,thundyInputStatus:'incomplete',thundyInventoryIncomplete:true};}
        const context=await getMessageAnalysisContext(message,tab.id,{fullMessage:full,attachments});
        if(!full.thundyInventoryIncomplete)await processAttachments(message,false,false,context);const text=extractTextFromParts(full.parts||full),urls=typeof messageUrlInventory==='function'?messageUrlInventory(full):extractUrls(text),eligibleUrls=filterUrls(urls);await indexedDB_save_links_to_db(message,eligibleUrls);
        await evaluateAndInjectThreats({tab,message,fullMessage:full,urls,filteredUrls:eligibleUrls,messageText:text,allowExternal:false,analysisContext:context});
        await coordinator.start(message,{tabId:tab.id,full,attachments,manual:false});
    }
    async function request(request,sender){
        if(typeof settingsReady!=='undefined')await settingsReady;
        const tabId=sender.tab?.id??request.tabId??(await browser.tabs.query({active:true,currentWindow:true}))[0]?.id;
        let message;
        try { message = await getFirstDisplayedMessage(tabId,{throwOnError:true}); }
        catch (_) { throw typedError('SCAN_MESSAGE_READ',msg('scanFailure_message_read')); }
        if(!message||message.id!==request.messageId)throw Error('MESSAGE_CONTEXT_CHANGED');
        const context=await getMessageAnalysisContext(message,tabId);if(request.contextToken&&request.contextToken!==context.snapshotId)throw Error('MESSAGE_CONTEXT_CHANGED');
        if (!mayTransmitExternally()) throw typedError(EXTERNAL_ANALYSIS_DISABLED,msg('bannerConsentMissing'));
        if(request.persist){if((await ThundySecurity.read()).admin)await ThundySecurity.authorized(sender,request.token);await addSenderOptIn(extractEmailAddress(message.author).toLowerCase());}
        return {success:true,...await coordinator.start(message,{tabId,manual:true,refresh:request.operation==='refresh'})};
    }
    let restartTimer=null;
    function reconfigure(){coordinator.invalidate();if(restartTimer)clearTimeout(restartTimer);restartTimer=setTimeout(async()=>{const seen=new Set();for(const tab of await browser.tabs.query({}).catch(()=>[])){try{const message=await getFirstDisplayedMessage(tab.id);if(message&&!seen.has(message.id)){seen.add(message.id);await display(tab,message);}}catch(_){}}},200);}
    function attachmentPending(messageId, partName) {
        const job = coordinator.get(messageId);
        return !!job && ['queued','running'].includes(job.state) && job.providers?.hybridanalysis?.checks.some(check =>
            check.kind === 'hash' && !check.reason) && !!coordinator.contextFor(messageId)?.model.data.rows.some(row =>
            row.provider === 'hybridanalysis' && row.resource === 'attachment:'+partName &&
            (row.state === 'running' || row.completion === 'pending'));
    }

    return {...coordinator,commonReason,sensitiveLink,reconfigure,display,request,mode,plan,attachmentPending};
})();
