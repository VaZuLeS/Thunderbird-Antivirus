async function providerDiagnosticContext(context,provider,purpose,configured=true){
    if(typeof ThundyApiDiagnostics==='undefined')return context;
    try{
        const id=context?.diagnosticRun||await ThundyApiDiagnostics.beginRun(purpose);
        if(!id)return context;
        const result={...context,diagnosticRun:id,diagnosticOwnRun:!context?.diagnosticRun,event:event=>{ThundyApiDiagnostics.event(id,'assessment',{provider,...event});if(!context?.diagnosticRun&&event.phase==='finish')ThundyApiDiagnostics.endRun(id,event.state==='failed'?'failed':event.completion==='pending'?'pending':event.state==='incomplete'||event.verdict==='unknown'?'incomplete':'complete');return context?.event?.(event);}};
        const reason=!configured?'unconfigured':!mayTransmitExternally()?'disabled':null;
        ThundyApiDiagnostics.event(id,'precondition',{provider,state:reason?'blocked':'complete',reason});
        if(reason)ThundyApiDiagnostics.endRun(id,'blocked');return result;
    }catch(_){return context;}
}
// Provider adapters. All calls enforce the shared consent and host policy.
function getHybridAnalysisOptions(method, body = null, isUrl = false) {
    if (!apikey_hybridanalysis) throw new Error(uiText("ui_086", "API-Key fehlt."));
    const options = {
        method: method,
        headers: {
            accept: 'application/json',
            'api-key': apikey_hybridanalysis
        }
    };
    if (body) {
        options.body = body;
    }
    if (isUrl) {
        options.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
    return options;
}

async function checkAbuseIPDB(ip, apikey, analysisContext = null) {
    analysisContext=await providerDiagnosticContext(analysisContext,'abuseipdb','analysis',!!apikey);
    if (typeof ThundyAnalysis !== 'undefined') analysisContext = ThundyAnalysis.withCache(analysisContext, 'abuseipdb', 'ip', ip);
    if (!mayTransmitExternally()) return null;
    await requireHostPermission('https://api.abuseipdb.com/api/v2/check').catch(error=>{if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{state:'blocked',reason:'permission'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}throw error;});
    try {
        const response = await apiGateway.fetchWithTimeout(`https://api.abuseipdb.com/api/v2/check?ipAddress=${ip}&maxAgeInDays=90`, {
            method: 'GET', analysisContext,
            headers: {
                'Key': apikey,
                'Accept': 'application/json'
            }
        });
        if (response.status === 200) {
            const data = await response.json();
            if (data?.data?.isWhitelisted === true) return false;
            if (Number.isFinite(data?.data?.abuseConfidenceScore)) return data.data.abuseConfidenceScore > 50;
        } else if (response.status === 429) {
            Logger.warn("AbuseIPDB: " + uiText('abuseipdbRateLimited', 'The AbuseIPDB rate limit or quota was reached. Please try again later.'));
        } else if (response.status === 401 || response.status === 403) {
            Logger.warn("AbuseIPDB: " + uiText('abuseipdbInvalidKey', 'Invalid or unauthorized AbuseIPDB API key.'));
        }
    } catch (e) {
        Logger.error("Fehler bei AbuseIPDB Abfrage", e);
    }
    return null;
}

async function checkVirusTotalIP(ip, apikey, analysisContext = null) {
    analysisContext=await providerDiagnosticContext(analysisContext,'virustotal','analysis',!!apikey);
    if (typeof ThundyAnalysis !== 'undefined') analysisContext = ThundyAnalysis.withCache(analysisContext, 'virustotal', 'ip', ip);
    if (!mayTransmitExternally()) return null;
    await requireHostPermission('https://www.virustotal.com/api/v3/ip_addresses/' + ip).catch(error=>{if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{state:'blocked',reason:'permission'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}throw error;});
    try {
        const response = await apiGateway.fetchWithTimeout(`https://www.virustotal.com/api/v3/ip_addresses/${ip}`, {
            method: 'GET', analysisContext,
            headers: {
                'x-apikey': apikey,
                'Accept': 'application/json'
            }
        });
        if (response.status === 200) {
            const data = await response.json();
            const count = data?.data?.attributes?.last_analysis_stats?.malicious;
            if (Number.isFinite(count)) return count > 0;
        } else if (response.status === 404) {
            Logger.info("VirusTotal IP: " + uiText('virustotalNotFound', 'Element not yet recorded in VirusTotal database.'));
        } else if (response.status === 429) {
            Logger.warn("VirusTotal IP: " + uiText('virustotalRateLimited', 'The VirusTotal rate limit or quota was reached. Please try again later.'));
        } else if (response.status === 401 || response.status === 403) {
            Logger.warn("VirusTotal IP: " + uiText('virustotalInvalidKey', 'Invalid or unauthorized VirusTotal API key.'));
        }
    } catch (e) {
        Logger.error("Fehler bei VirusTotal IP Abfrage", e);
    }
    return null;
}

async function checkVirusTotal(hash, apikey, analysisContext = null) {
    analysisContext=await providerDiagnosticContext(analysisContext,'virustotal','analysis',!!apikey);
    if (typeof ThundyAnalysis !== 'undefined') analysisContext = ThundyAnalysis.withCache(analysisContext, 'virustotal', 'hash', hash);
    if (!apikey) return null;
    if (!mayTransmitExternally()) return null;
    if (vtCache.has(hash)) {
        const stats = await vtCache.get(hash);
        if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'cache',{provider:'virustotal',state:stats?'complete':'failed'});if(analysisContext.diagnosticOwnRun)ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,stats?'complete':'failed');}
        if (stats && analysisContext && typeof ThundyAnalysis !== 'undefined') analysisContext.cached('virustotal', 'hash', !Number.isFinite(stats.malicious) ? 'unknown' : stats.malicious > 0 ? 'malicious' : stats.suspicious > 0 ? 'suspicious' : 'none', ThundyAnalysis.cacheTime('virustotal', 'hash', hash));
        return stats;
    }

    let checkPromise = (async () => {
        const url = `https://www.virustotal.com/api/v3/files/${hash}`;
        const validateResponse = data => {
            const id = data?.data?.id;
            if (id != null && (typeof id !== 'string' || id.toLowerCase() !== hash.toLowerCase())) {
                throw Object.assign(new Error('VirusTotal file reference mismatch'), {code:'resource_mismatch'});
            }
        };
        const options = {
            method: 'GET', analysisContext:{...analysisContext,validateResponse},
            headers: {
                'x-apikey': apikey,
                'accept': 'application/json'
            }
        };
        try {
            await requireHostPermission(url).catch(error=>{if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{state:'blocked',reason:'permission'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}throw error;});
            const response = await apiGateway.fetchWithTimeout(url, options);
            if (response.status === 200) {
                const data = await response.json();
                validateResponse(data);
                if (data && data.data && data.data.attributes && data.data.attributes.last_analysis_stats) {
                    const {attributes} = data.data;
                    const detections = typeof ThundyProviderResults !== 'undefined' ?
                        ThundyProviderResults.virusTotalDetections(attributes) : [];
                    return detections.length ? {...attributes.last_analysis_stats,detections} : attributes.last_analysis_stats;
                }
            } else if (response.status === 404) {
                Logger.info("VirusTotal: " + uiText('virustotalNotFound', 'Element not yet recorded in VirusTotal database.'));
            } else if (response.status === 429) {
                Logger.warn("VirusTotal: " + uiText('virustotalRateLimited', 'The VirusTotal rate limit or quota was reached. Please try again later.'));
            } else if (response.status === 401 || response.status === 403) {
                Logger.warn("VirusTotal: " + uiText('virustotalInvalidKey', 'Invalid or unauthorized VirusTotal API key.'));
            }
            return null;
        } catch (e) {
            Logger.error("Fehler bei VirusTotal Abfrage:", e);
            return null;
        }
    })();

    if (vtCache.size >= MAX_VT_CACHE_SIZE) {
        const firstKey = vtCache.keys().next().value;
        vtCache.delete(firstKey);
    }
    vtCache.set(hash, checkPromise);

    let stats = await checkPromise;
    if (stats === null) {
        // Remove from cache on failure so it can be retried
        vtCache.delete(hash);
    }

    return stats;
}

async function checkURLhaus(domain, apikey, analysisContext = null, {throwOnFailure = false} = {}) {
    analysisContext=await providerDiagnosticContext(analysisContext,'urlhaus','analysis',!!apikey);
    if (typeof ThundyAnalysis !== 'undefined') analysisContext = ThundyAnalysis.withCache(analysisContext, 'urlhaus', 'domain', domain);
    if (!apikey) return null;
    if (!mayTransmitExternally()) return null;
    try {
        await requireHostPermission('https://urlhaus-api.abuse.ch/v1/host/').catch(error=>{if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{state:'blocked',reason:'permission'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}throw error;});
        const body = new URLSearchParams();
        body.append('host', domain);
        const response = await apiGateway.fetchWithTimeout('https://urlhaus-api.abuse.ch/v1/host/', {
            method: 'POST', analysisContext,
            headers: {
                'Auth-Key': apikey,
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: body.toString()
        });
        if (response.status === 404 && throwOnFailure) return false;
        if (response.status === 200) {
            const data = await response.json();
            if (data.query_status === 'ok') return Number(data.url_count) > 0 || (Array.isArray(data.urls) && data.urls.length > 0);
            if (['no_results','host_not_found','not_found'].includes(data.query_status)) return false;
            if (throwOnFailure) throw Object.assign(Error('URLhaus'), {code:data.query_status === 'invalid_api_key' ? 'invalid_key' : 'invalid_response'});
            if (data.query_status === 'invalid_api_key') Logger.warn("URLhaus: " + uiText('urlhausInvalidKey', 'Invalid or unauthorized URLhaus API key.'));
        } else if (response.status === 429) {
            Logger.warn("URLhaus: " + uiText('urlhausRateLimited', 'The URLhaus rate limit or quota was reached. Please try again later.'));
        } else if (response.status === 401 || response.status === 403) {
            Logger.warn("URLhaus: " + uiText('urlhausInvalidKey', 'Invalid or unauthorized URLhaus API key.'));
        }
        if (throwOnFailure) {
            const retryAfter = response.status === 429 ? Number(response.headers?.get?.('retry-after')) : null;
            throw Object.assign(Error('URLhaus'), {code:response.status === 429 ? 'rate_limited' : [401,403].includes(response.status) ? 'invalid_key' : 'http_'+response.status,
                httpStatus:response.status, retryAfter});
        }
    } catch (e) {
        if (throwOnFailure) throw e;
        Logger.error("Fehler bei URLhaus Abfrage", e);
    }
    return null;
}

function extractUrlscanBrandNames(verdicts) {
    const rawBrands = [
        ...(Array.isArray(verdicts?.urlscan?.brands) ? verdicts.urlscan.brands : []),
        ...(Array.isArray(verdicts?.overall?.brands) ? verdicts.overall.brands : [])
    ];
    const names = [];
    const seen = new Set();
    for (const item of rawBrands) {
        const label = typeof item === 'string'
            ? item.trim()
            : (item && typeof item === 'object' ? String(item.name || item.key || '').trim() : '');
        if (label && !seen.has(label.toLowerCase())) {
            seen.add(label.toLowerCase());
            names.push(label);
        }
    }
    return names;
}

async function checkUrlscanIo(url, apikey, analysisContext = null, authorize = null) {
    analysisContext=await providerDiagnosticContext(analysisContext,'urlscan','link',!!apikey);
    let submittedUuid=null;
    if (!apikey) return null;
    if (!mayTransmitExternally()) return null;
    if (!tierAtLeast('max')) {if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{provider:'urlscan',state:'blocked',reason:'policy'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}return { status: 'NOT_CHECKED' };}
    try {
        await requireHostPermission('https://urlscan.io/api/v1/scan/').catch(error=>{if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun){ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'precondition',{state:'blocked',reason:'permission'});ThundyApiDiagnostics.endRun(analysisContext.diagnosticRun,'blocked');}throw error;});
        // Start Scan
        // 🛡️ Sentinel: Prevent sensitive URL leakage by defaulting to 'unlisted' instead of 'public' visibility
        const body = JSON.stringify({ url, visibility: 'unlisted' });
        const scanRes = await apiGateway.fetchWithTimeout('https://urlscan.io/api/v1/scan/', {
            method: 'POST', analysisContext,
            headers: {
                'API-Key': apikey,
                'Content-Type': 'application/json'
            },
            body, authorizeTransfer:authorize?.(body)
        });

        let errData = null;
        if (!scanRes.ok) {
            try { errData = await scanRes.json(); } catch (_) {}
        }

        if (scanRes.status === 400) {
            const errorCode=ThundyProviderResults.urlscanRejection(errData),dns=errorCode==='domain_unresolvable',invalid=errorCode==='invalid_request';
            Logger.warn('urlscan.io: HTTP 400 ('+errorCode+')');
            return { status: 'ERROR',errorCode,httpStatus:400,details:uiText(dns?'urlscanDnsError':invalid?'urlscanInvalidRequest':'urlscanSubmissionRejected',dns?'The provider could not resolve the target domain.':invalid?'The provider rejected invalid submission parameters.':'The provider rejected the submission; the response does not establish a DNS failure.') };
        }

        if (scanRes.status === 429) {
            const retryAfter = errData?.retry_after || Number(scanRes.headers?.get?.('retry-after')) || null;
            return {
                status: 'ERROR',
                errorCode: 'rate_limited', httpStatus: 429,
                retryAfter: Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null,
                details: uiText('urlscanRateLimited', 'The urlscan.io rate limit or quota was reached. Please try again later.')
            };
        }

        if (scanRes.status === 401 || scanRes.status === 403) {
            return { status: 'ERROR', errorCode: 'invalid_key', httpStatus: scanRes.status, details: uiText('urlscanInvalidKey', 'Invalid or unauthorized urlscan.io API key.') };
        }

        if (!scanRes.ok) return {status:'ERROR', errorCode:'http_'+scanRes.status, httpStatus:scanRes.status};

        const scanData = await scanRes.json().catch(error => {
            if (authorize) error.uploadSent = true;
            throw error;
        });
        const uuid = scanData?.uuid;
        if (typeof uuid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uuid)) {
            throw Object.assign(new Error(uiText("ui_101", "Keine UUID von urlscan.io erhalten.")), {uploadSent:!!authorize});
        }
        submittedUuid = uuid;

        if(analysisContext?.submitted)await analysisContext.submitted(uuid);
        if (authorize) return {status:'SUBMITTED',uuid};
        const result=await pollUrlscanIoResult(uuid, apikey, analysisContext, {fresh:true,requestedUrl:url});
        return {...result,uuid};
    } catch (e) {
        if (authorize && (submittedUuid || e?.uploadSent || e?.code)) {
            if (submittedUuid) e.uploadSent = true;
            throw e;
        }
        Logger.warn('urlscan.io request failed');
        return { status: 'ERROR', errorCode: e.code || 'fetch_failed', details: uiText('checkOutcome_failed','Provider request failed.'),...(submittedUuid?{uuid:submittedUuid}:{}) };
    }
}

async function pollUrlscanIoResult(uuid, apikey, analysisContext = null, {fresh=false,submittedAt=Date.now(),requestedUrl=null,maxTime=90000,preflight} = {}) {
    analysisContext=await providerDiagnosticContext(analysisContext,'urlscan','report',!!apikey);
    // Fresh scans need at least 30 seconds; refreshing an existing UUID can start sooner.
    let waitTime = fresh ? Math.max(1000,30000-(Date.now()-submittedAt)) : 2000;
    let elapsed = 0;
    let retainedAssessment = null;
    const failure=(errorCode,details,extra={})=>({status:'ERROR',errorCode,details,...extra,...(retainedAssessment?{assessment:ThundyProviderResults.merge(retainedAssessment,{assessmentVersion:1,completion:'failed',signals:[],state:'failed'})}:{})});
    const deadline = Date.now() + maxTime;

    function matchesReport(data) {
        if (data?.task?.uuid && data.task.uuid !== uuid) return false;
        if (!requestedUrl || data?.task?.url == null) return true;
        try { return new URL(data.task.url).href === new URL(requestedUrl).href; }
        catch (_) { return false; }
    }
    const pollContext = analysisContext ? {
        ...analysisContext,
        validateResponse:data=>{analysisContext.validateResponse?.(data);if(!matchesReport(data))throw Object.assign(Error('RESOURCE_MISMATCH'),{code:'RESOURCE_MISMATCH'});},
        // Every poll must balance its start, including pending reports.
        event: evt => analysisContext.event(evt)
    } : null;

    while (elapsed < maxTime && Date.now() < deadline) {
        assertExternalAnalysisAllowed();
        analysisContext?.guard?.();
        if(typeof ThundyApiDiagnostics!=='undefined'&&analysisContext?.diagnosticRun)ThundyApiDiagnostics.event(analysisContext.diagnosticRun,'wait',{provider:'urlscan',state:'pending',durationMs:Math.min(waitTime,Math.max(0,deadline-Date.now()))});
        analysisContext?.event?.({phase:'wait',provider:'urlscan',scope:'report',durationMs:Math.min(waitTime,Math.max(0,deadline-Date.now()))});
        if (analysisContext?.signal) await apiGateway.pause(Math.min(waitTime, Math.max(0, deadline - Date.now())),analysisContext.signal);
        else await new Promise(r => setTimeout(r, Math.min(waitTime, Math.max(0, deadline - Date.now()))));
        elapsed += waitTime;
        waitTime = Math.min(waitTime * 1.5, 10000); // 1.5x backoff, max 10s

        if (Date.now() >= deadline) break;
        if (preflight) await preflight();
        let resultRes;
        try { resultRes = await apiGateway.fetchWithTimeout(`https://urlscan.io/api/v1/result/${encodeURIComponent(uuid)}/`, {
            method: 'GET', analysisContext: pollContext,
            headers: {
                'API-Key': apikey,
                'Accept': 'application/json'
            }
        }, Math.min(15000, deadline - Date.now()));
        } catch(error) {
            analysisContext?.guard?.();
            return failure(error.code==='RESOURCE_MISMATCH'?'resource_mismatch':error.code || 'fetch_failed',uiText('checkOutcome_failed','Provider request failed.'));
        }
        if (resultRes.status === 200) {
            const resultData = await resultRes.json();

            if(!matchesReport(resultData)) return failure('resource_mismatch');
            const assessment=ThundyProviderResults.merge(retainedAssessment,ThundyProviderResults.evaluate('urlscan',resultData,'report'));
            retainedAssessment=assessment;
            const reasons=[];
            if(assessment.verdict==='malicious')addReason(reasons,'ui_102','Die URL wurde von urlscan.io generell als bösartig eingestuft.');
            else if(assessment.verdict==='suspicious')addReason(reasons,'providerSuspicious','The provider reported suspicious indicators.');
            const brandNames=extractUrlscanBrandNames(resultData.verdicts||{});
            if(assessment.verdict==='malicious'&&resultData.verdicts?.urlscan?.malicious===true&&brandNames.length)addReason(reasons,'visualImpersonation','Visuelle Erkennung: Die Seite gibt sich als $1 aus (Phishing-Verdacht).',[brandNames.join(', ')]);
            const rawReportUrl = typeof resultData?.task?.reportURL === 'string' && /^https:\/\/urlscan\.io\/result\//i.test(resultData.task.reportURL)
                ? resultData.task.reportURL
                : `https://urlscan.io/result/${encodeURIComponent(uuid)}/`;

            analysisContext?.event?.({...assessment,provider:'urlscan',scope:'url',phase:'assessment',observedAt:Date.now()});
            if(assessment.completion==='pending')continue;
            const visual=assessment.verdict==='malicious'&&resultData.verdicts?.urlscan?.malicious===true&&brandNames.length>0;
            const detections=ThundyProviderResults.urlscanDetections(resultData,assessment);
            return {status:ThundyProviderResults.urlscanStatus(assessment,visual),assessment,reasons,reportUrl:rawReportUrl,
                ...(detections.length ? {detections} : {}),...(assessment.errorCode?{errorCode:assessment.errorCode}:{})};
        } else if (resultRes.status === 404) {
            // Not ready yet, continue polling
        } else if (resultRes.status === 410) {
            return failure('result_gone',uiText('urlscanResultGone','This result was deleted by urlscan.io. Updating cannot restore it; a new submission requires an explicit scan.'),{terminal:true,httpStatus:410});
        } else if (resultRes.status === 429) {
            const retryAfter = Number(resultRes.headers?.get?.('retry-after'));
            return failure('rate_limited',uiText('urlscanRateLimited', 'The urlscan.io rate limit or quota was reached. Please try again later.'),{httpStatus:429,...(retryAfter > 0 ? {retryAfter} : {})});
        } else if (resultRes.status === 401 || resultRes.status === 403) {
            return failure('invalid_key',uiText('urlscanInvalidKey', 'Invalid or unauthorized urlscan.io API key.'),{httpStatus:resultRes.status});
        } else {
            return failure('http_'+resultRes.status,uiText('analysisErrorHttp','The provider rejected the request.')+' (HTTP '+resultRes.status+')',{httpStatus:resultRes.status});
        }
    }

    return { status: 'TIMEOUT', errorCode: 'timeout', ...(retainedAssessment?{assessment:retainedAssessment}:{}), details: uiText('urlscanTimeoutDetails', 'The result was not ready within the polling window. The accepted scan can be checked again without a new submission.') };
}
