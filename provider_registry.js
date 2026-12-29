/* Capability and data contract shared by transport, settings and result views. */
const ThundyProviders = (() => {
    const registry = {
        hybridanalysis:{name:'Hybrid Analysis',hosts:['hybrid-analysis.com','www.hybrid-analysis.com'],origin:'https://hybrid-analysis.com/*',header:'api-key',key:'apikey',capabilities:{hash:'strict',report:'strict',file:'balanced',url:'max'},test:{url:'https://hybrid-analysis.com/api/v2/overview/e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'}},
        virustotal:{name:'VirusTotal',hosts:['www.virustotal.com','virustotal.com'],origin:'https://www.virustotal.com/*',header:'x-apikey',key:'virustotalApikey',capabilities:{hash:'strict',ip:'strict'},test:{url:'https://www.virustotal.com/api/v3/ip_addresses/8.8.8.8'}},
        urlhaus:{name:'URLhaus',hosts:['urlhaus-api.abuse.ch'],origin:'https://urlhaus-api.abuse.ch/*',header:'Auth-Key',key:'urlhausApikey',capabilities:{domain:'strict'},test:{url:'https://urlhaus-api.abuse.ch/v1/host/',method:'POST',body:'host=example.com'}},
        abuseipdb:{name:'AbuseIPDB',hosts:['api.abuseipdb.com'],origin:'https://api.abuseipdb.com/*',header:'Key',key:'ipReputationApiKey',capabilities:{ip:'strict'},test:{url:'https://api.abuseipdb.com/api/v2/check?ipAddress=1.1.1.1&maxAgeInDays=90'}},
        urlscan:{name:'urlscan.io',hosts:['urlscan.io','www.urlscan.io'],origin:'https://urlscan.io/*',header:'API-Key',key:'urlscanApikey',capabilities:{url:'max',report:'max'},test:{url:'https://urlscan.io/api/v1/search/?q=domain:example.com&size=1'}}
    };
    function identify(address,method='GET') {
        const url=new URL(address);if(url.protocol!=='https:'||url.username||url.password) throw Error('PROVIDER_URL_INVALID');
        const entry=Object.entries(registry).find(([,v])=>v.hosts.includes(url.hostname));if(!entry)throw Error('PROVIDER_UNKNOWN');
        const [provider,config]=entry;const path=url.pathname;
        let scope;
        if(provider==='hybridanalysis') scope=path.includes('quick-scan/file')?'file':path.includes('quick-scan/url')?'url':path.includes('/report/')||path.includes('/quick-scan/')?'report':'hash';
        else if(provider==='virustotal')scope=path.includes('/ip_addresses/')?'ip':'hash';
        else scope=provider==='urlhaus'?'domain':provider==='abuseipdb'?'ip':path.includes('/result/')?'report':'url';
        return {provider,config,scope};
    }
    registry.hybridanalysis.scanKinds={hash:true,url:true};registry.virustotal.scanKinds={hash:true};registry.urlhaus.scanKinds={domain:true};registry.abuseipdb.scanKinds={ip:true};registry.urlscan.scanKinds={url:true};registry.urlscan.submitConcurrency=1;
    registry.urlscan.rateLimits={host:'urlscan.io',maxSeconds:86400,headerActions:{public:'submit-public',unlisted:'submit-unlisted',private:'submit-private',result:'result',search:'search'}};
    // Fixed operation names only: never retain a resource or a credential in a bucket key.
    function rateLimit(address,options={}) {
        const {config}=identify(address,options.method);if(!config.rateLimits)return null;
        const path=new URL(address).pathname.replace(/\/$/,''),method=(options.method||'GET').toUpperCase();let action;
        if(method==='POST'&&path==='/api/v1/scan'){
            let visibility;try{visibility=JSON.parse(options.body||'{}').visibility;}catch(_){}
            action='submit-'+(['public','unlisted','private'].includes(visibility)?visibility:visibility===undefined?'public':'unknown');
        }else if(method==='GET'&&/^\/api\/v1\/result\/[^/]+$/.test(path))action='result';
        else if(method==='GET'&&path==='/api/v1/search')action='search';
        return action?{key:config.rateLimits.host+':'+action,host:config.rateLimits.host,action,maxSeconds:config.rateLimits.maxSeconds,headerActions:config.rateLimits.headerActions}:null;
    }
    for(const [id,config] of Object.entries(registry))config.normalize=(info,status,data)=>({...ThundyAnalysis.response({...info,provider:id},status,data),...(['hybridanalysis','urlscan'].includes(id)&&status>=200&&status<300?ThundyProviderResults.evaluate(id,data,info.scope):['hybridanalysis','urlscan'].includes(id)?{assessmentVersion:1,completion:status===404?id==='urlscan'?'pending':'unknown':'failed',signals:[],conflicts:[]}:{} )});
    function enabled(settings, provider, scope) {
        if (scope === 'ip') return settings.ipReputationEnabled !== false;
        return !Array.isArray(settings.disabledProviders) || !settings.disabledProviders.includes(provider);
    }
    function requiresTransferApproval(address, method = 'GET') {
        const {scope} = identify(address, method);
        return method.toUpperCase() === 'POST' && (scope === 'url' || scope === 'file');
    }
    async function enforce(address,options={}) {
        const {provider,config,scope}=identify(address,options.method);
        const test=options.keyTest===true;
        if(test) {
            if(address!==config.test.url || (options.method||'GET')!==(config.test.method||'GET') || (options.body||'')!==(config.test.body||''))throw Error('KEY_TEST_INVALID');
        }
        if (!test && requiresTransferApproval(address, options.method) && typeof options.authorizeTransfer !== 'function') {
            throw Object.assign(Error('TRANSFER_APPROVAL_REQUIRED'), {code:'TRANSFER_APPROVAL_REQUIRED'});
        }
        if(!await browser.permissions.contains({origins:[config.origin]}))throw Object.assign(Error('HOST_PERMISSION_MISSING'),{code:'HOST_PERMISSION_MISSING'});
        const settings=await browser.storage.local.get(['externalAnalysisConsent','privacyTier','disabledProviders','ipReputationEnabled']);
        // VirusTotal uses a fixed IP to test either credential. Its file key can
        // still be tested when only IP reputation is paused.
        const testScope = test && provider === 'virustotal' && !options.keyTestIpReputation ? undefined : scope;
        if(!enabled(settings,provider,testScope))throw Object.assign(Error('PROVIDER_DISABLED'),{code:'PROVIDER_DISABLED'});
        if(test)return;
        if(settings.externalAnalysisConsent!==true)throw Object.assign(Error('EXTERNAL_ANALYSIS_DISABLED'),{code:'EXTERNAL_ANALYSIS_DISABLED'});
        const order={strict:0,balanced:1,max:2};
        if((order[settings.privacyTier]??0)<order[config.capabilities[scope]||'max'])throw Object.assign(Error('TIER_BLOCKS_REQUEST'),{code:'TIER_BLOCKS_REQUEST'});
    }
    async function test(provider,key,authorization=null,ipReputation=false) {
        const config=registry[provider];if(!config||typeof key!=='string'||!key.trim())return {status:'empty'};
        const options={method:config.test.method||'GET',headers:{[config.header]:key.trim(),Accept:'application/json'},
            credentials:'omit',cache:'no-store',keyTest:true,keyTestAuthorization:authorization,keyTestIpReputation:ipReputation};
        if(provider==='hybridanalysis')options.headers['User-Agent']='Falcon activity client';
        if(config.test.body){options.body=config.test.body;options.headers['Content-Type']='application/x-www-form-urlencoded';}
        try {
            const response=await apiGateway.fetchWithTimeout(config.test.url,options,10000);
            const data=typeof response.json==='function'?await response.json().catch(()=>null):null;
            // urlscan search is public. HTTP 200 also occurs with an anonymous IP quota.
            const authenticatedRead = provider === 'urlscan' && response.status === 200 &&
                response.headers?.get?.('X-Rate-Limit-Scope')?.trim() === 'user' && Array.isArray(data?.results);
            const accepted = provider === 'urlscan' ? authenticatedRead : [200, 404].includes(response.status);
            const status = response.status === 401 || response.status === 403 || data?.query_status === 'invalid_api_key'
                ? 'invalid_key' : response.status === 429 ? 'rate_limited' : accepted ? 'valid' : 'error';
            return {status,...(status==='error'?{code:response.status,reason:response.status>=500?'server_error':'invalid_response'}:{}),httpStatus:response.localBackoff?null:response.status,...(response.localBackoff?{localBackoff:true}:{}),...(authenticatedRead && status === 'valid' ? {authenticatedRead:true} : {}),capability:'read-test',uploadVerified:false,observedAt:Date.now()};
        } catch (error) {
            if (error.code === 'PROVIDER_DISABLED') return {status:'disabled'};
            if (error.code === 'HOST_PERMISSION_MISSING') return {status:'permission_denied'};
            if (error.code === 'ADMIN_LOCKED') return {status:'error',reason:'admin_locked'};
            const reason = ['timeout','cancelled','invalid_json','network_error'].includes(error.code) ? error.code :
                error.name === 'SyntaxError' ? 'invalid_json' : 'network_error';
            return {status:'error',reason,message:'Connection failed'};
        }
    }
    function connectionTest(provider, record) {
        if (provider === 'urlscan' && record?.status === 'valid' && record.authenticatedRead !== true) return undefined;
        return record;
    }

    function metadata(provider,data,httpStatus) {
        const result={httpStatus};
        if (provider === 'hybridanalysis') result.scannerIssues = ThundyProviderResults.scannerIssues(data);
        const jobId=provider==='urlscan'?data?.uuid||data?.task?.uuid:provider==='hybridanalysis'?data?.submission_id||data?.job_id||data?.id:null;
        if(typeof jobId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(jobId))result.providerJobId=jobId;
        const stats=provider==='virustotal'?data?.data?.attributes?.last_analysis_stats:null;
        if(stats){if(Number.isFinite(stats.malicious))result.maliciousCount=stats.malicious;if(Number.isFinite(stats.suspicious))result.suspiciousCount=stats.suspicious;result.totalCount=Object.values(stats).filter(Number.isFinite).reduce((a,b)=>a+b,0);}
        if(provider==='abuseipdb'){if(Number.isFinite(data?.data?.abuseConfidenceScore))result.providerScore=data.data.abuseConfidenceScore;if(Number.isFinite(data?.data?.totalReports))result.reportCount=data.data.totalReports;if(data?.data?.isWhitelisted===true)result.providerVerdict='whitelisted';}
        if(provider==='urlscan'&&Number.isFinite(data?.verdicts?.overall?.score))result.providerScore=data.verdicts.overall.score;
        if(provider==='hybridanalysis'&&Number.isFinite(data?.threat_score))result.providerScore=data.threat_score;
        if(provider==='urlhaus'&&['ok','no_results','invalid_api_key'].includes(data?.query_status))result.providerVerdict=data.query_status;
        const verdict=data?.verdict;
        if(['malicious','suspicious','clean','whitelisted','no specific threat'].includes(verdict))result.providerVerdict=verdict;
        return result;
    }
    return {registry,identify,enabled,enforce,test,connectionTest,metadata,rateLimit,requiresTransferApproval};
})();
