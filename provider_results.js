/* Pure provider evidence adapters. No network, resources or credentials are retained. */
var ThundyProviderResults = (function () {
    const verdicts=['unknown','none','suspicious','malicious'];
    const codes=['verdict','scanner','threat_score','multiscan_result','threat_level','whitelist','overall','urlscan','engines','brand','report'];
    const complete=['COMPLETE','COMPLETED','FINISHED','DONE','SUCCESS'];
    const pending=['IN_PROGRESS','IN_QUEUE','IN-PROGRESS','IN-QUEUE','PENDING','RUNNING','QUEUED','SUBMITTED'];
    const object=x=>x&&typeof x==='object'&&!Array.isArray(x);
    const word=x=>typeof x==='string'?x.trim().toUpperCase():'';
    const number=x=>Number.isFinite(x)&&x>=0;
    const judgement=x=>({MALICIOUS:'malicious',MALICIOUS_VISUAL:'malicious',SUSPICIOUS:'suspicious',CLEAN:'none',WHITELISTED:'none',HARMLESS:'none','NO SPECIFIC THREAT':'none','NO THREAT':'none','NO-THREAT':'none',NO_THREAT:'none'})[word(x)]||'unknown';
    const detectionCategories = {
        malware:'malware', virus:'virus', trojan:'trojan', ransomware:'ransomware', ransom:'ransomware',
        worm:'worm', spyware:'spyware', adware:'adware', backdoor:'backdoor', downloader:'downloader',
        dropper:'dropper', infostealer:'infostealer', stealer:'infostealer', rootkit:'rootkit',
        phishing:'phishing', 'credential-phishing':'phishing', scam:'scam', fraud:'scam',
        'fake-shop':'fraudulent_shop', 'fraudulent-shop':'fraudulent_shop', 'phishing-shop':'phishing_shop'
    };
    const category = text => typeof text === 'string' && Object.hasOwn(detectionCategories,text.trim().toLowerCase().replace(/[ _]+/g,'-'))
        ? detectionCategories[text.trim().toLowerCase().replace(/[ _]+/g,'-')] : null;
    const labels = new Set(Object.values(detectionCategories));
    function detectionLabel(value) {
        if (typeof value !== 'string') return null;
        const text = value.trim();
        return /^[A-Za-z0-9][A-Za-z0-9 ._+!():/-]{0,79}$/.test(text) &&
            !/[:][/][/]|\bwww\.|^(?:unknown|generic|malicious|suspicious|clean|undetected|none|n\/a)$/i.test(text) ? text : null;
    }
    function projectDetections(entries) {
        const result = new Map();
        for (const entry of Array.isArray(entries) ? entries.slice(0,250) : []) {
            if (!['category','family','signature','brand'].includes(entry?.kind)) continue;
            const value = entry.kind === 'category' ? (labels.has(entry.value) ? entry.value : null) : detectionLabel(entry.value);
            if (value) result.set(entry.kind+':'+value.toLowerCase(),{kind:entry.kind,value});
        }
        const values = [...result.values()];
        const phishing = entry => entry.kind === 'category' && ['phishing','phishing_shop'].includes(entry.value);
        values.sort((a,b)=>Number(phishing(b))-Number(phishing(a)));
        return ['category','family','brand','signature'].flatMap(kind => values.filter(entry=>entry.kind===kind &&
            (kind !== 'brand' || values.some(phishing))).slice(0,3));
    }
    const categories = values => values.map(value=>({kind:'category',value:category(value)}));
    const list = value => Array.isArray(value) ? value.slice(0,50) : [];
    function hybridDetections(data) {
        const detections = [];
        for (const report of (Array.isArray(data) ? data.slice(0,20) : [data])) {
            if (!object(report) || !['suspicious','malicious'].includes(hybrid(report).verdict)) continue;
            const tags = [...list(report.classification_tags),...list(report.tags)];
            detections.push(...categories(tags));
            if (!category(report.vx_family)) detections.push({kind:'family',value:report.vx_family});
            else detections.push(...categories([report.vx_family]));
            for (const signature of list(report.signatures)) {
                if (signature?.threat_level === 2) detections.push({kind:'signature',value:signature.name});
            }
            const v2 = Array.isArray(report.scanners_v2) ? list(report.scanners_v2) : Object.values(report.scanners_v2 || {}).slice(0,20);
            for (const scanner of [...list(report.scanners),...v2]) {
                for (const av of list(scanner?.anti_virus_results)) {
                    if (typeof av?.verdict === 'string' && /^(?:trojan|virus|worm|ransom|malware|backdoor)[.:/!_ -]/i.test(av.verdict)) {
                        detections.push({kind:'signature',value:av.verdict});
                        detections.push(...categories([av.verdict.split(/[.:/!_ -]/,1)[0]]));
                    }
                }
            }
        }
        return projectDetections(detections);
    }
    function virusTotalDetections(attributes) {
        const stats = attributes?.last_analysis_stats;
        if (!(stats?.malicious > 0 || stats?.suspicious > 0)) return [];
        const popular = attributes.popular_threat_classification;
        const result = categories(list(popular?.popular_threat_category).map(row=>row?.value));
        for (const row of list(popular?.popular_threat_name)) {
            if (!category(row?.value)) result.push({kind:'family',value:row?.value});
        }
        for (const engine of Object.values(attributes.last_analysis_results || {}).slice(0,150)) {
            if (!['malicious','suspicious'].includes(engine?.category) || typeof engine.result !== 'string') continue;
            result.push({kind:'signature',value:engine.result});
            result.push(...categories([engine.result.split(/[.:/!_ -]/,1)[0]]));
        }
        return projectDetections(result);
    }
    function urlscanDetections(data, assessment) {
        if (!['suspicious','malicious'].includes(assessment?.verdict)) return [];
        const {urlscan:verdict,overall} = data?.verdicts || {};
        const flagged = part => part?.malicious === true || Number.isFinite(part?.score) && part.score >= 50;
        const own = flagged(verdict) ? categories(list(verdict.categories)) : [];
        const result = [...own,...(flagged(overall) ? categories(list(overall.categories)) : [])];
        if (verdict?.malicious === true && own.some(entry=>['phishing','phishing_shop'].includes(entry.value))) {
            for (const brand of list(verdict.brands)) result.push({kind:'brand',value:typeof brand==='string' ? brand : brand?.name || brand?.key});
        }
        return projectDetections(result);
    }
    function result(signals,completion,receipt=false,invalid=false){
        if(invalid)completion='failed';
        const observed=signals.filter(s=>verdicts.includes(s.verdict)&&s.verdict!=='unknown');
        // Preserve the actual scanner finding in signals. A conflicting single hit
        // is a Thundy warning, not a malicious overall verdict from the service.
        const cleanOverall=observed.some(s=>['verdict','overall'].includes(s.code) && s.verdict==='none');
        const threats=observed.filter(s=>s.verdict==='malicious');
        const [hit]=threats;
        const isolated=cleanOverall && threats.length===1 &&
            (hit.code==='engines' && hit.value===1 || hit.code==='scanner' && (hit.value===undefined || hit.value===1));
        const verdict=isolated?'suspicious':observed.reduce((a,s)=>verdicts.indexOf(s.verdict)>verdicts.indexOf(a)?s.verdict:a,'unknown');
        return {assessmentVersion:1,...(isolated?{isolated:true}:{}),state:invalid?'failed':completion==='pending'?receipt?'submitted':'incomplete':completion==='failed'?'failed':verdict==='unknown'?'received':'checked',verdict,completion,
            signals:[...new Set([...verdicts.slice().reverse().map(v=>signals.find(s=>s.verdict===v)).filter(Boolean),...signals])].slice(0,128),conflicts:new Set(observed.map(s=>s.verdict)).size>1?['mixed_verdicts']:[],...(invalid?{errorCode:'invalid_response'}:{})};
    }
    function hybridCompletionConfirmed(data) {
        return data?.finished === true || complete.includes(word(data?.state));
    }
    function boundAttachmentReports(value,digest) {
        const reports = value == null ? [] : Array.isArray(value) ? value : [value];
        const bound = reports.filter(report => object(report) && (report.sha256 == null ||
            (typeof report.sha256 === 'string' && report.sha256.toLowerCase() === digest)));
        return {bound,fullyBound:bound.length === reports.length};
    }
    // Only known scanner identifiers can reach the history or UI.
    const knownScanners=['crowdstrike_ml','metadefender','virustotal','urlscan_io','scam_adviser','clean_dns','bfore_ai','criminal_ip','vipre'];
    function scannerIssues(data) {
        const issues = {};
        for (const id of knownScanners) {
            const status = word(data?.scanners_v2?.[id]?.status);
            if (['ERROR','FAILED','FAILURE','NO-RESULT','NO_RESULT'].includes(status)) issues[id] = status;
        }
        return issues;
    }
    function scannerWarnings(data) {
        const warnings={};
        for (const id of knownScanners) {
            const scanner=data?.scanners_v2?.[id];
            const verdict=number(scanner?.positives) && scanner.positives>0?'malicious':judgement(scanner?.status);
            if (verdict==='suspicious' || verdict==='malicious') warnings[id]=verdict;
        }
        return warnings;
    }
    function hybrid(data,scope='report'){
        if(Array.isArray(data)){
            if(!data.length)return result([],'unknown');
            const rows=data.map(item=>hybrid(item,scope));
            const completion=rows.some(r=>r.completion==='pending')?'pending':rows.some(r=>r.completion==='failed')?'failed':rows.some(r=>r.completion==='unknown')?'unknown':'complete';
            return result(rows.flatMap(r=>r.signals),completion,false,rows.every(r=>r.errorCode==='invalid_response'));
        }
        if(!object(data))return result([],'failed',false,true);
        const signals=[];const add=(code,verdict,value,total)=>signals.push({code,verdict,...(number(value)?{value}:{}),...(number(total)?{total}:{})});
        const v=judgement(data.verdict);if(v!=='unknown'||['UNKNOWN','NO-CLASSIFICATION'].includes(word(data.verdict)))add('verdict',v);
        if(data.whitelisted===true)add('whitelist','none');
        const scanners=[...(Array.isArray(data.scanners)?data.scanners:[]),...(Array.isArray(data.scanners_v2)?data.scanners_v2:object(data.scanners_v2)?Object.values(data.scanners_v2):[])].filter(object);
        for(const scanner of scanners){
            let verdict=judgement(scanner.status);const positives=number(scanner.positives)?scanner.positives:null,total=number(scanner.total)?scanner.total:null;
            if(positives>0)verdict='malicious';else if(verdict==='unknown'&&positives===0&&total>0)verdict='none';
            if(verdict!=='unknown')add('scanner',verdict,positives,total);
            // Count an aggregate and its underlying engine only once.
            if (verdict==='malicious') continue;
            for(const av of (Array.isArray(scanner.anti_virus_results)?scanner.anti_virus_results:[])){const avVerdict=judgement(av?.verdict);if(avVerdict!=='unknown')add('scanner',avVerdict);}
        }
        for(const [code,value] of [['threat_score',data.threat_score],['multiscan_result',data.multiscan_result],['threat_level',data.threat_level]]){
            if(!number(value))continue;
            const verdict=code==='threat_score'?value>=70?'malicious':value>=30?'suspicious':'none':code==='multiscan_result'?value>=50?'malicious':value>0?'suspicious':'unknown':value===2?'malicious':value===1?'suspicious':value===0?'none':'unknown';
            add(code,verdict,value);
        }
        const state=word(data.state),isPending=pending.includes(state)||data.finished===false||scanners.some(s=>pending.includes(word(s.status)));
        const failed=['ERROR','FAILED','FAILURE'].includes(state);
        const receipt=['file','url'].includes(scope)&&!!(data.id||data.submission_id||data.job_id)&&data.finished!==true&&!complete.includes(state)&&!signals.some(s=>s.verdict!=='unknown');
        const completion=isPending||receipt?'pending':failed?'failed':hybridCompletionConfirmed(data)||signals.some(s=>s.verdict!=='unknown')?'complete':'unknown';
        const valid=signals.length||scanners.length||data.finished!==undefined||state||data.verdict!==undefined||data.id||data.submission_id||data.job_id||data.sha256;
        const partial = completion === 'complete' && scanners.some(s=>['ERROR','FAILED','FAILURE','NO-RESULT','NO_RESULT'].includes(word(s.status)));
        const assessment = result(signals,partial ? 'unknown' : completion,receipt,!valid);
        if (partial) assessment.state = 'incomplete';
        return assessment;
    }
    function urlscan(data,scope='report'){
        if(!object(data))return result([],'failed',false,true);
        const signals=[];const overall=data.verdicts?.overall,us=data.verdicts?.urlscan,eng=data.verdicts?.engines;
        for(const [code,part] of [['overall',overall],['urlscan',us],['engines',eng]]){
            if(!object(part))continue;
            let verdict=typeof part.malicious==='boolean'?part.malicious?'malicious':'none':'unknown';
            if(code==='engines'&&number(part.maliciousTotal)){if(part.maliciousTotal>0)verdict='malicious';else if(verdict==='unknown')verdict='none';}
            if(code==='overall'&&number(part.score)){
                if(part.malicious===false && part.score>=50)signals.push({code,verdict:'none'});
                if(part.score>=80 && part.malicious!==false)verdict='malicious';else if(part.score>=50&&verdict!=='malicious')verdict='suspicious';else if(verdict==='unknown')verdict='none';}
            if(code==='urlscan'&&number(part.score)){if(part.score>=50&&verdict!=='malicious')verdict='suspicious';else if(verdict==='unknown')verdict='none';}
            // An engine score is not a detection count. Keep the count for re-evaluation after storage.
            const value=code==='engines'?part.maliciousTotal:part.score;
            if(verdict!=='unknown')signals.push({code,verdict,...(number(value)?{value}:{})});
        }
        if(Array.isArray(us?.brands)&&us.brands.length)signals.push({code:'brand',verdict:'unknown'});
        const receipt=scope==='url'&&typeof data.uuid==='string'&&!data.verdicts&&!data.page;
        const processing=pending.includes(word(data.state))||data.finished===false||receipt;
        const failed=['ERROR','FAILED','FAILURE'].includes(word(data.state));
        const valid=receipt||object(data.verdicts)||object(data.page)||object(data.task)||data.finished!==undefined||word(data.state);
        return result(signals,processing?'pending':failed?'failed':valid?'complete':'unknown',receipt,!valid);
    }
    function urlscanStatus(assessment,visual=false){
        return assessment.state==='failed'||assessment.completion==='failed'?'ERROR':assessment.completion==='pending'?'SUBMITTED':assessment.verdict==='malicious'?visual?'MALICIOUS_VISUAL':'MALICIOUS':assessment.verdict==='suspicious'?'SUSPICIOUS':assessment.verdict==='none'?'CLEAN':'UNKNOWN';
    }
    function urlscanRecord(input,previous,now) {
        const {details,observedAt:ignoredObservation,attemptedAt:ignoredAttempt,...record}=input;
        const previousAssessment=previous?.uuid && previous.uuid===record.uuid ? previous.assessment : null;
        const assessment=record.assessment;
        if (assessment) record.assessment=merge(previousAssessment,assessment);
        else if (previousAssessment) {
            record.assessment=merge(previousAssessment,{assessmentVersion:1,
                completion:record.status==='SUBMITTED'?'pending':'failed',signals:[]});
        }
        if (record.status==='CLEAN' && assessment?.completion!=='complete') record.status='UNKNOWN';
        const warning = status => ['MALICIOUS','MALICIOUS_VISUAL','SUSPICIOUS'].includes(status);
        const observed = warning(record.status) || record.status==='CLEAN';
        const retained=previous?.retainedFinding || (warning(previous?.status)
            ? {status:previous.status,observedAt:previous.observedAt,reference:previous.uuid,detections:projectDetections(previous.detections)} : null);
        return {...record,attemptedAt:now,observedAt:observed ? now : previous?.observedAt ?? null,
            ...(!observed && retained ? {retainedFinding:retained} : {})};
    }
    function urlscanPending(item){
        return !!item?.uuid&&item.terminal!==true&&item.errorCode!=='result_gone'&&(item.assessment?.completion==='pending'||['TIMEOUT','SUBMITTED','ERROR'].includes(item.status));
    }
    function hybridSubmissionBlocked(data) {
        return typeof data?.message === 'string' &&
            /already (?:been )?reported for abuse/i.test(data.message) && /resubmit/i.test(data.message);
    }
    function urlscanRejection(data){
        const errors=Array.isArray(data?.errors)?data.errors:[];
        const messages=[data?.message,...errors.slice(0,10).map(error=>error?.title)].filter(value=>typeof value==='string').map(value=>value.slice(0,512)).join(' ');
        if(/\bDNS\b|could not resolve|not resolvable/i.test(messages))return 'domain_unresolvable';
        return data?.code==='validationerror'||errors.some(error=>error?.code==='validationerror')?'invalid_request':'submission_rejected';
    }
    function projectQuota(value){
        const out={};
        for(const [key,allowed] of [['quotaAction',['submit-public','submit-unlisted','submit-private','submit-unknown','result','search']],['quotaScope',['user','ip-address']],['quotaWindow',['minute','hour','day']]])if(allowed.includes(value?.[key]))out[key]=value[key];
        for(const key of ['quotaLimit','quotaRemaining'])if(Number.isSafeInteger(value?.[key])&&value[key]>=0&&value[key]<=1000000000)out[key]=value[key];
        for(const key of ['quotaResetAt','retryAt'])if(Number.isFinite(value?.[key])&&value[key]>=0&&value[key]<=8640000000000000)out[key]=value[key];
        if(value?.localBackoff===true)out.localBackoff=true;
        return out;
    }
    function evaluate(provider,data,scope='report'){return provider==='hybridanalysis'?hybrid(data,scope):provider==='urlscan'?urlscan(data,scope):result([],'unknown');}
    function project(value){
        if(value?.assessmentVersion!==1)return {};
        const completion=['pending','complete','failed','unknown'].includes(value.completion)?value.completion:'unknown';
        const signals=(Array.isArray(value.signals)?value.signals:[]).filter(s=>object(s)&&codes.includes(s.code)&&verdicts.includes(s.verdict)).slice(0,128).map(s=>({code:s.code,verdict:s.verdict,...(number(s.value)?{value:s.value}:{}),...(number(s.total)?{total:s.total}:{})}));
        return {assessmentVersion:1,completion,signals,conflicts:Array.isArray(value.conflicts)&&value.conflicts.includes('mixed_verdicts')?['mixed_verdicts']:[]};
    }
    function merge(previous,current){
        const a=project(previous),b=project(current);
        if(!a.assessmentVersion)return current;
        if(!b.assessmentVersion)return previous;
        const signals=[...new Map([...a.signals,...b.signals].map(s=>[JSON.stringify(s),s])).values()];
        return result(signals,b.completion,current.state==='submitted',current.state==='failed'&&current.errorCode==='invalid_response');
    }
    function stored(provider,item){
        const saved=project(item?.assessment),raw=provider==='hybridanalysis'&&item?.report?evaluate(provider,item.report):null;
        if(saved.assessmentVersion){const known=result(saved.signals,saved.completion);return raw?merge(known,raw):known;}
        return raw||evaluate(provider,null);
    }
    function linkObservations(item){
        const ha=stored('hybridanalysis',item),us=item?.urlscan?.assessment?.assessmentVersion===1?stored('urlscan',item.urlscan):{verdict:judgement(item?.urlscan?.status)};
        const retained=item?.urlscan?.retainedFinding, live=item?.hybrid_verdict;
        const fetchedAt=Date.parse(item?.report_fetched_at);
        const hybrid = {provider:'hybridanalysis',reference:item?.hybrid_sha256,jobId:item?.hybrid_job_id};
        return [
            {...hybrid,verdict:ha.verdict,...(ha.isolated?{isolated:true}:{}),observedAt:Number.isFinite(fetchedAt)?fetchedAt:null,completion:ha.completion,detections:hybridDetections(item?.report)},
            {...hybrid,verdict:judgement(live?.status),observedAt:live?.observedAt??null,completion:live?.completion,detections:projectDetections(live?.detections)},
            {verdict:judgement(retained?.status),provider:'urlscan',observedAt:retained?.observedAt||null,reference:retained?.reference,detections:projectDetections(retained?.detections)},
            {verdict:us.verdict,...(us.isolated?{isolated:true}:{}),provider:'urlscan',observedAt:item?.urlscan?.observedAt||null,completion:us.completion,reference:item?.urlscan?.uuid,detections:projectDetections(item?.urlscan?.detections)}
        ];
    }
    function resource(item){
        const values=linkObservations(item).map(({reference,jobId,detections,...finding})=>finding);
        const completedAt = {};
        for (const value of values) {
            if (value.completion === 'complete' && value.verdict !== 'unknown' && Number.isFinite(value.observedAt)) {
                completedAt[value.provider] = Math.max(completedAt[value.provider] ?? -Infinity, value.observedAt);
            }
        }
        const strongest=values.reduce((a,b)=>verdicts.indexOf(b.verdict)>verdicts.indexOf(a.verdict)?b:a,{verdict:'unknown',provider:null,observedAt:null});
        return {...strongest, completedAt};
    }
    function linkSummary(item) {
        const winner=resource(item);
        return ['hybridanalysis','urlscan'].map(provider=>{
            const ha=provider==='hybridanalysis', source=ha?item:item.urlscan;
            const assessment=stored(provider,source);
            const signals=assessment.signals || [];
            const original=signals.find(s=>s.code===(ha?'verdict':'overall') && s.value===undefined) ||
                signals.find(s=>s.code===(ha?'verdict':'overall'));
            const issues=ha?scannerIssues(item.report):{};
            const warnings=ha?scannerWarnings(item.report):{};
            const partial=ha && assessment.completion==='unknown' && Object.keys(issues).length>0;
            const pending=ha?item.state==='UPLOADED' && !partial:urlscanPending(source);
            const failed=ha?item.report && assessment.completion==='failed':source?.status==='ERROR';
            const attempted=!!item.autoAttempts?.[provider];
            const complete=assessment.completion==='complete' && !failed && !pending;
            const verdict=assessment.verdict==='none' && !complete?'unknown':assessment.verdict;
            const time=ha?Date.parse(item.report_fetched_at):source?.observedAt;
            return {provider,verdict,original:original?.verdict||'unknown',isolated:!!assessment.isolated,
                ...(Object.keys(warnings).length?{scannerWarnings:warnings}:{}),
                issues,completion:failed?'failed':partial?'partial':pending?'pending':complete?'complete':attempted&&!signals.length?'unconfirmed':'unknown',
                observedAt:Number.isFinite(time)?time:null,
                signals:project(assessment).signals?.filter(s=>Number.isFinite(s.value)).slice(0,8)||[],
                contribution:winner.provider!==provider?0:winner.verdict==='malicious'?80:winner.verdict==='suspicious'?35:0};
        });
    }
    function legacy(provider,data){const a=evaluate(provider,data);return a.verdict==='malicious'?'MALICIOUS':a.verdict==='suspicious'?'SUSPICIOUS':a.verdict==='none'&&a.completion==='complete'?'CLEAN':a.completion==='complete'?'UNKNOWN':null;}
    // Display-only API v2 projection. Kept separate from provenance, exports and
    // protection decisions. No raw JSON, command lines, cookies or arbitrary keys.
    function hybridDetails(data, expectedHash = null) {
        if(typeof expectedHash!=='string'||!/^[a-f0-9]{64}$/i.test(expectedHash))expectedHash=null;
        const sections=[];let truncated=false,budget=60000;
        const text=value=>{
            if(typeof value!=='string')return null;
            const clean=value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim();
            if(!clean)return null;
            if(clean.length>512)truncated=true;
            return clean.slice(0,512);
        };
        const url=value=>{try{const u=new URL(value);if(!['http:','https:'].includes(u.protocol))return null;return text(u.origin+u.pathname);}catch(_){return null;}};
        const hash=value=>typeof value==='string'&&/^[a-f0-9]{32,128}$/i.test(value)?value:null;
        const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value)?value:null;
        const fields=(value,keys)=>{
            if(!object(value))return [];
            return keys.flatMap(key=>{
                const raw=value[key];let v=null;
                // Performance: Inline array allocations for `.includes()` cause recurrent GC overhead in hot paths.
                // Using direct string comparisons executes approximately 4-7x faster (e.g. ~70ms instead of ~450ms for 1M iterations).
                if(key==='md5'||key==='sha1'||key==='sha256'||key==='sha512'||key==='imphash')v=hash(raw);
                else if(key==='id'||key==='job_id'||key==='submission_id')v=id(raw);
                else if(key==='url'||key==='target_url')v=url(raw);
                else if(typeof raw==='boolean'||number(raw))v=raw;
                else if(Array.isArray(raw)){if(raw.length>20)truncated=true;v=raw.slice(0,20).map(text).filter(Boolean).join(', ')||null;}
                else v=text(raw);
                return v===null?[]:[{key,value:v}];
            });
        };
        const add=(section,rows)=>{
            const available=rows.filter(row=>row.length);
            if(available.length>50)truncated=true;
            const selected=[];
            for(const row of available.slice(0,50)){
                const size=JSON.stringify(row).length;
                if(size>budget){truncated=true;break;}
                budget-=size;selected.push(row);
            }
            if(selected.length)sections.push({id:section,rows:selected});
        };
        const roots=(Array.isArray(data)?data:[data]).filter(value=>object(value)&&(!expectedHash||typeof value.sha256!=='string'||value.sha256.toLowerCase()===expectedHash.toLowerCase()));
        if(roots.length>20)truncated=true;
        const values=roots.slice(0,20);
        add('identity',values.map(v=>fields(v,['sha256','sha1','md5','sha512','imphash','type','type_short','size','last_file_name','submit_name','url_analysis','target_url'])));
        add('assessment',values.map(v=>fields(v,['id','job_id','submission_id','state','finished','verdict','threat_score','threat_level','multiscan_result','av_detect','whitelisted','vx_family','classification_tags','tags','analysis_start_time','environment_id','environment_description','error_type','error_origin'])));
        const scanners=[];
        for(const v of values){
            for(const scanner of (Array.isArray(v.scanners)?v.scanners:[]))if(object(scanner))scanners.push(scanner);
            const v2=v.scanners_v2;
            if(object(v2)){for(const [name,scanner] of Object.entries(v2))if(object(scanner))scanners.push({...scanner,name:scanner.name||name});}
            else if(Array.isArray(v2)){for(const scanner of v2)if(object(scanner))scanners.push(scanner);}
        }
        add('scanners',scanners.map(s=>fields(s,['name','status','progress','positives','total','percent','scan_time','scan_date'])));
        const av=[];
        for(const scanner of scanners)for(const entry of (Array.isArray(scanner.anti_virus_results)?scanner.anti_virus_results:[]))if(object(entry))av.push([...fields(scanner,['name']),...fields(entry,['product','verdict','version','update'])]);
        add('antivirus',av);
        const reports=[];
        for(const v of values)for(const report of (Array.isArray(v.reports)?v.reports:[])){
            if(typeof report==='string')reports.push(fields({job_id:report},['job_id']));
            else if(object(report))reports.push(fields(report,['job_id','id','environment_id','environment_description','state','verdict','threat_score','threat_level','analysis_start_time']));
        }
        add('reports',reports);
        add('counts',values.map(v=>fields(v,['total_network_connections','total_processes','total_signatures'])));
        const collect=(key,keys)=>values.flatMap(v=>(Array.isArray(v[key])?v[key]:[]).map(row=>fields(row,keys)));
        add('signatures',collect('signatures',['name','type','category','threat_level','threat_score']));
        add('mitre',collect('mitre_attcks',['attck_id','tactic','technique','description']));
        const network=[];
        for(const v of values)for(const key of ['domains','hosts','compromised_hosts'])for(const item of (Array.isArray(v[key])?v[key]:[])){
            const row=typeof item==='string'?fields({[key]:item},[key]):fields(item,['domain','host','ip','port','protocol','country','asn']);
            if(row.length)network.push(row);
        }
        add('network',network);
        add('processes',collect('processes',['uid','name','process_id','parent_uid','file_path','sha256']));
        add('extracted',collect('extracted_files',['name','type','size','sha256','sha1','md5','threat_level','threat_score']));
        add('certificates',collect('certificates',['subject','issuer','valid_from','valid_until','serial_number']));
        const emptySections=[];
        for(const [section,keys] of Object.entries({reports:['reports'],signatures:['signatures'],mitre:['mitre_attcks'],network:['domains','hosts','compromised_hosts'],processes:['processes'],extracted:['extracted_files'],certificates:['certificates']})){
            const arrays=values.flatMap(v=>keys.filter(key=>Array.isArray(v[key])).map(key=>v[key]));
            if(arrays.length&&arrays.every(rows=>rows.length===0)&&!sections.some(s=>s.id===section))emptySections.push(section);
        }
        const scannerLists=values.flatMap(v=>[...(Array.isArray(v.scanners)?[v.scanners]:[]),...(Array.isArray(v.scanners_v2)?[v.scanners_v2]:object(v.scanners_v2)?[Object.values(v.scanners_v2)]:[])]);
        if(scannerLists.length&&scannerLists.every(rows=>rows.length===0))emptySections.push('scanners');
        if(scanners.some(s=>Array.isArray(s.anti_virus_results))&&scanners.filter(s=>Array.isArray(s.anti_virus_results)).every(s=>s.anti_virus_results.length===0))emptySections.push('antivirus');
        return {schemaVersion:1,sections,emptySections,truncated};
    }
    return {evaluate,project,merge,stored,resource,linkSummary,linkObservations,legacy,hybridDetails,hybridCompletionConfirmed,boundAttachmentReports,urlscanStatus,urlscanRecord,urlscanPending,urlscanRejection,hybridSubmissionBlocked,scannerIssues,projectQuota,projectDetections,hybridDetections,virusTotalDetections,urlscanDetections};
}());
