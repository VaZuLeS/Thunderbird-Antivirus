const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const tick=()=>new Promise(setImmediate);
const source=fs.readFileSync('scan_jobs.js','utf8');
function coordinator(run=async()=>{}) {
 let now=1000000,seq=0;const timers=new Map(),changes=[];
 const c=vm.createContext({AbortController});vm.runInContext(source.split('const ThundyScans=')[0]+'globalThis.create=createScanCoordinator;',c);
 const env={now:()=>now,uuid:()=>String(++seq),setTimeout:fn=>{timers.set(++seq,fn);return seq;},clearTimeout:id=>timers.delete(id),prepare:async input=>({fingerprint:input.content||'same',providers:{}}),begin:async()=>{},run,changed:async(job,value)=>changes.push(JSON.parse(JSON.stringify(value)))};
 return {s:c.create(env),env,changes,advance:ms=>{now+=ms;for(const fn of [...timers.values()])fn();}};
}
test('accepted is not completed; multiple windows and clicks share one running job',async()=>{
 let finish,started=0;const f=coordinator(async job=>{started++;job.total=1;await new Promise(r=>finish=r);job.completed++;});
 const first=await f.s.start({id:1}),other=await f.s.start({id:1},{manual:true});
 assert.equal(first.id,other.id);assert.equal(other.attached,true);assert.equal(started,1);assert.equal(other.state,'running');
 finish();await f.s.settled(1);assert.equal(f.s.get(1).state,'completed');
 const cached=await f.s.start({id:1});assert.equal(cached.id,first.id);
 const repeated=await f.s.start({id:1},{manual:true});assert.notEqual(repeated.id,first.id);await tick();finish();await f.s.settled(1);
});
test('deadline and configuration changes reject late results and invalidate revisions',async()=>{
 let late,guard;const f=coordinator(async(job,assert)=>{guard=()=>assert(job);await new Promise(r=>late=r);assert(job);});
 await f.s.start({id:1});await tick();f.advance(300001);assert.equal(f.s.get(1).state,'incomplete');assert.throws(guard,/SCAN_CANCELLED/);late();await f.s.settled(1);
 const previous=f.s.revision(1);await f.s.start({id:1,content:'changed'});assert.notEqual(f.s.revision(1),previous);await tick();f.s.invalidate();assert.throws(guard,/SCAN_CANCELLED/);late();await f.s.settled(1);
});
test('automatic freshness expires after fifteen minutes, pending and partial remain distinct',async()=>{
 const f=coordinator(async job=>{job.total=1;job.pending=true;});await f.s.start({id:1});await f.s.settled(1);assert.equal(f.s.get(1).state,'pending');
 const previous=f.s.get(1).id;f.advance(900001);await f.s.start({id:1});await f.s.settled(1);assert.notEqual(f.s.get(1).id,previous);
 const partial=coordinator(async job=>{job.total=2;job.errors=1;});await partial.s.start({id:1});await partial.s.settled(1);assert.equal(partial.s.get(1).state,'incomplete');
});
function runtime(overrides={}){
 const settings={scanMode:'allDisplayed',autoScanLinks:true,externalAnalysisConsent:true,privacyTier:'max',apikey:'synthetic-ha',urlscanApikey:'synthetic-us',...overrides};
 const url = 'https://example.invalid/target';
 const stored={fixture:{links:[{url,state:'UPLOADED',hybrid_quick_scan_id:'hybrid-job',urlscan:{status:'SUBMITTED',uuid:'urlscan-job'}}]}},calls=[],events=[];let permission=true;
 const message={id:1,author:'sender@example.invalid',headerMessageId:'fixture'},full={parts:[{body:'https://example.invalid/target'}],headers:{}};
 const context={model:{data:{schemaVersion:1,rows:[]}},tabs:new Set([7]),snapshotId:'context',schedule(){},flush:async()=>{},forLinks:async()=>({event:e=>events.push(e)}),forAttachment:()=>({event:e=>events.push(e)})};
 const b={storage:{local:{get:async keys=>Object.fromEntries((typeof keys==='string'?[keys]:keys).map(k=>[k,settings[k]]))}},messages:{listAttachments:async()=>[],getAttachmentFile:async()=>new Blob(['file'])},tabs:{query:async()=>[{id:7}]}};
 const c=vm.createContext({browser:b,crypto:webcrypto,TextEncoder,URL,URLSearchParams,AbortController,Blob,setTimeout,clearTimeout,console,
 extractEmailAddress:x=>x,extractPublicIPs:()=>[],hasHostPermissionFor:async()=>permission,loadSettings:async()=>{},readFullForAnalysis:async()=>full,extractTextFromParts:parts=>parts[0].body,extractUrls:text=>[text],filterUrls:x=>x,
 resolveMessageStorageKey:m=>m.headerMessageId,getAnalysisRuntimeId:()=> 'test-runtime',getMessageAnalysisContext:async()=>context,getSharedDB:async()=>({}),getFromStore:async(db,store,key)=>structuredClone(stored[key]),updateStore:async(db,store,key,edit)=>{stored[key]=edit(structuredClone(stored[key]));},
 apiGateway:{fetchWithTimeout:async(url,options)=>{calls.push({url,method:options.method});return {status:200,json:async()=>({id:'hybrid-job',finished:true,verdict:'clean'})};},pause:async()=>{}},getHybridAnalysisOptions:(method,body)=>({method,body}),quickScanReport:x=>x,extractHybridVerdictFromOverview:x=>x?.verdict,
 checkUrlscanIo:async(url,key,ctx)=>{calls.push({url,provider:'urlscan',submit:true});await ctx.submitted('urlscan-job');return {uuid:'urlscan-job',status:'CLEAN',assessment:{assessmentVersion:1,completion:'complete',signals:[{code:'overall',verdict:'none'}]}};},pollUrlscanIoResult:async uuid=>{calls.push({uuid,refresh:true,provider:'urlscan'});return {status:'CLEAN',assessment:{assessmentVersion:1,completion:'complete',signals:[{code:'overall',verdict:'none'}]}};},
 indexedDB_save_links_to_db:async()=>{},collectThreatEvaluationOptions:async()=>({}),calculateThreatScore:()=>({score:0}),localContentCoverage:()=>({state:'checked'}),recordLocalCoverage:()=>{},injectThreatBanner:async()=>{},getFirstDisplayedMessage:async()=>message,
 bindDisplayedAnalysisMessage:async()=>{},processAttachments:async()=>{},injectTimeOfClickProtection:async()=>{},evaluateAndInjectThreats:async()=>{},vtCache:new Map(),urlhausCache:new Map(),ipReputationCache:new Map(),mayTransmitExternally:()=>settings.externalAnalysisConsent,
 });
 vm.runInContext(['runtime.js','provider_results.js','provider_registry.js'].map(file=>fs.readFileSync(file,'utf8')).join('\n')+'\n'+source+'\nglobalThis.scans=ThundyScans;',c);
 return {s:c.scans,c,settings,stored,calls,events,context,message,full,permission:value=>permission=value};
}
test('a later scan on a colliding storage key retains the first occurrence job metadata',async()=>{
 const f=runtime();
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 const first=f.c.readOccurrenceMetadata(f.stored.fixture,'test-runtime',1).scanJobMeta;
 assert.ok(first?.fingerprint);
 f.message.id=2;
 await f.s.request({messageId:2,contextToken:'context'},{tab:{id:7}});await f.s.settled(2);
 const second=f.c.readOccurrenceMetadata(f.stored.fixture,'test-runtime',2).scanJobMeta;
 assert.ok(second?.fingerprint);
 assert.notEqual(second.fingerprint,first.fingerprint);
 assert.equal(JSON.stringify(f.c.readOccurrenceMetadata(f.stored.fixture,'test-runtime',1).scanJobMeta),JSON.stringify(first));
 assert.equal(f.c.readOccurrenceMetadata(f.stored.fixture,'next-runtime',1).scanJobMeta,undefined);
});
test('a completed attachment lookup stores evidence with the observed time and message proof', async () => {
 const f = runtime({apikey:'',urlscanApikey:'',virustotalApikey:'synthetic-vt'});
 const hash = 'a'.repeat(64);
 const observedAt = Date.parse('2026-11-01T10:00:00Z');
 f.c.browser.messages.getRaw = async () => new File(['mail'],'message.eml');
 f.c.browser.messages.listAttachments = async () => [{partName:'1.2',name:'sample.txt',size:4}];
 f.c.get_sha256_hash = async () => hash;
 f.c.attachmentMessageContentProof = async () => 'raw-v1:4:' + hash;
 f.c.ThundyAnalysis = {cacheTime:()=>observedAt};
 f.c.checkVirusTotal = async () => ({malicious:2,suspicious:0});
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});
 await f.s.settled(1);
 const attachment = f.stored.fixture.attachments[0];
 assert.equal(attachment.hybrid_sha256,hash);
 assert.equal(attachment.messageContentProof,'raw-v1:4:' + hash);
 assert.equal(attachment.virustotalObservedAt,new Date(observedAt).toISOString());
});
for(const failure of ['read','hash','size'])test('scan coverage retains '+failure+' omissions beside successful links',async()=>{
 const f=runtime({scanMode:'manual',apikey:''});
 f.c.browser.messages.listAttachments=async()=>[{partName:'1.2',name:'private-name.bin',size:failure==='size'?26*1024*1024:12}];
 f.c.browser.messages.getAttachmentFile=async()=>{if(failure==='read')throw Error('secret read detail');return new Blob(['file']);};
 f.c.get_sha256_hash=async()=>{throw Error('secret hash detail');};
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 const job=f.s.get(1);assert.equal(job.state,'incomplete');assert.equal(job.assessmentIncomplete,true);
 assert.equal(job.coverage.attachments[failure==='size'?'sizeLimited':'readFailed'],1);
 assert.equal(f.stored.fixture.links[0].urlscan.status,'CLEAN');
 assert.equal(JSON.stringify(job).includes('private-name'),false);assert.equal(JSON.stringify(job).includes('secret'),false);
});
test('resource limits report omitted counts without preparing or submitting excess resources',async()=>{
 const f=runtime({scanMode:'manual',apikey:''});let reads=0;
 f.c.browser.messages.listAttachments=async()=>Array.from({length:101},(_,i)=>({partName:String(i),name:'fixture',size:4}));
 f.c.browser.messages.getAttachmentFile=async()=>{reads++;return new Blob(['file']);};f.c.get_sha256_hash=async()=> 'a'.repeat(64);
 f.c.extractUrls=()=>Array.from({length:101},(_,i)=>`https://example.invalid/${i}`);
 f.stored.fixture.links=f.c.extractUrls().map((url,i)=>({url,urlscan:{status:'SUBMITTED',uuid:'job-'+i}}));
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 const job=f.s.get(1);assert.equal(job.state,'incomplete');assert.equal(reads,100);
 assert.equal(job.coverage.attachments.omitted,1);assert.equal(job.coverage.attachments.prepared,100);assert.equal(job.coverage.urls.omitted,1);
 assert.equal(f.calls.filter(x=>x.refresh).length,100);assert.equal(f.calls.filter(x=>x.submit).length,0);
});
test('full source archives preserve prior revisions while reports are refreshed',async()=>{
 const f=runtime({scanMode:'manual',apikey:''});f.context.model.data.rows=[{state:'checked',verdict:'none'}];
 const snapshots=Object.fromEntries(Array.from({length:64},(_,i)=>[String(i),{savedAt:i,snapshot:{rows:[]}}]));
 f.stored.fixture.analysisSourceSnapshots=structuredClone(snapshots);
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.s.get(1).state,'completed');assert.equal(f.calls.length,1);
 assert.deepEqual(f.stored.fixture.analysisSourceSnapshots,snapshots);assert.equal(f.context.sourceSessionOnly,true);
});
test('opening or checking a message never submits new URLs without explicit per-service consent',async()=>{
 const f=runtime();f.stored.fixture.links=[];
 await f.s.display({id:7},f.message);await f.s.settled(1);
 assert.equal(f.calls.length,0);
 assert.equal(f.s.get(1).providers.urlscan.checks[0].reason,'transfer_approval');
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.calls.length,0);
 assert.equal(f.s.get(1).providers.hybridanalysis.checks.find(check=>check.kind==='url').reason,'transfer_approval');
});
test('finished polling for an earlier urlscan job cannot replace a new approved reference',async()=>{
 const f=runtime({apikey:''}),poll=f.c.pollUrlscanIoResult;
 f.c.pollUrlscanIoResult=async(...args)=>{
  f.stored.fixture.links[0].urlscan={uuid:'newly-approved',status:'SUBMITTED'};
  return poll(...args);
 };
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.calls[0].uuid,'urlscan-job');
 assert.deepEqual(f.stored.fixture.links[0].urlscan,{uuid:'newly-approved',status:'SUBMITTED'});
});
test('source storage failure does not start provider requests',async()=>{
 const f=runtime({apikey:''});f.c.updateStore=async()=>{throw Error('Quotas exhausted');};
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.s.get(1).reason,'storage_failed');assert.equal(f.calls.length,0);
});
test('storage failure after an accepted report read remains distinct from source archive capacity',async()=>{
 const f=runtime({apikey:''});
 const save=f.c.updateStore;
 f.c.updateStore=async(...args)=>{
  if(f.calls.length)throw new DOMException('Synthetic write failure','QuotaExceededError');
  return save(...args);
 };
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.calls.length,1);
 assert.equal(f.s.get(1).state,'incomplete');assert.equal(f.s.get(1).reason,'storage_failed');
 assert.equal(f.context.sourceSessionOnly,false);
});
for(const [reason,settings] of [['manual',{scanMode:'manual'}],['sender',{scanMode:'approvedSenders'}],['disabled',{externalAnalysisConsent:false}],['policy',{privacyTier:'strict'}],['links_disabled',{autoScanLinks:false}]])test('start requirements: '+reason,async()=>{
 const f=runtime(settings);await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.calls.length,0);
 assert.ok(f.s.get(1).providers.urlscan.checks.some(x=>x.reason===reason));
});
test('missing permission blocks requests and manual mode does not bypass consent or privacy tier',async()=>{
 const f=runtime();f.permission(false);await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.calls.length,0);assert.equal(f.s.get(1).providers.urlscan.checks[0].reason,'permission');
 const manual=runtime({scanMode:'manual'});await manual.s.request({messageId:1,contextToken:'context'},{});await manual.s.settled(1);assert.equal(manual.s.get(1).state,'completed');
 await assert.rejects(manual.s.request({messageId:2},{}),/MESSAGE_CONTEXT_CHANGED/);
});
test('one provider fails while the other persists its result; refresh reuses a pending identifier',async()=>{
 const f=runtime();f.c.apiGateway.fetchWithTimeout=async()=>({status:429});
 await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.s.get(1).state,'incomplete');assert.equal(f.stored.fixture.links[0].urlscan.status,'CLEAN');assert.equal(f.s.get(1).providers.hybridanalysis.error,'rate_limited');
 f.settings.apikey='';f.stored.fixture.links[0].urlscan.status='TIMEOUT';f.s.invalidate();
 const submissions=f.calls.filter(x=>x.submit).length;
 await f.s.request({messageId:1,operation:'refresh'},{});await f.s.settled(1);
 assert.equal(f.calls.filter(x=>x.submit).length,submissions);assert.ok(f.calls.some(x=>x.uuid==='urlscan-job'&&x.refresh));
});
test('legacy settings preserve sender scope and manual flag; provider capability registry supplies the plan',async()=>{
 const f=runtime({scanMode:undefined,alwaysManual:true});assert.equal(f.s.mode(f.settings),'manual');f.settings.alwaysManual=false;assert.equal(f.s.mode(f.settings),'approvedSenders');
 const plan=await f.s.plan(f.settings,f.message,[],['https://example.invalid']);assert.equal(plan.urlscan.checks[0].reason,'sender');
 f.settings.scanningEnabledSenders=[f.message.author];assert.equal((await f.s.plan(f.settings,f.message,[],['https://example.invalid'])).urlscan.checks[0].reason,'transfer_approval');
});

test('paused providers are excluded from scans while configured keys and unrelated checks remain available', async () => {
 const f = runtime({disabledProviders: ['hybridanalysis'], ipReputationEnabled: false,
     ipReputationProvider: 'virustotal', ipReputationApiKey: 'test-ip-key', virustotalApikey: 'test-file-key'});
 f.c.extractPublicIPs = () => ['1.1.1.1'];
 const plan = await f.s.plan(f.settings, f.message, [{partName: '1.2'}], ['https://example.invalid']);
 assert.equal(plan.hybridanalysis.configured, true);
 assert.ok(plan.hybridanalysis.checks.every(check => check.reason === 'provider_disabled'));
 assert.equal(plan.virustotal.checks.find(check => check.kind === 'ip').reason, 'provider_disabled');
 assert.equal(plan.virustotal.checks.find(check => check.kind === 'hash').reason, null);
 await f.s.display({id: 7}, f.message);
 await f.s.settled(1);
 assert.equal(f.calls.length, 1);
 assert.equal(f.calls[0].provider, 'urlscan');

 f.settings.ipReputationEnabled = true;
 f.settings.disabledProviders.push('virustotal');
 const ipOnlyPlan = await f.s.plan(f.settings, f.message, [{partName: '1.2'}], ['https://example.invalid']);
 assert.equal(ipOnlyPlan.virustotal.checks.find(check => check.kind === 'ip').reason, null);
 assert.equal(ipOnlyPlan.virustotal.checks.find(check => check.kind === 'hash').reason, 'provider_disabled');
});

test('accepted identifier survives a lost poll response and background restart in manual mode',async()=>{
 const f=runtime({apikey:''});f.c.pollUrlscanIoResult=async()=>({status:'ERROR',errorCode:'fetch_failed'});
 await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.stored.fixture.links[0].urlscan.uuid,'urlscan-job');assert.equal(f.s.get(1).state,'incomplete');
 const restarted=runtime({apikey:'',scanMode:'manual'});Object.assign(restarted.stored,structuredClone(f.stored));await restarted.s.display({id:7},restarted.message);assert.equal(restarted.calls.length,0);assert.equal(restarted.s.get(1).state,'incomplete');
 await restarted.s.request({messageId:1,operation:'refresh'},{});await restarted.s.settled(1);assert.ok(restarted.calls.some(x=>x.uuid==='urlscan-job'&&x.refresh));assert.equal(restarted.calls.filter(x=>x.submit).length,0);
});

test('cache deletion cancels work without repopulating records and permits a fresh job',async()=>{
 let finish;const f=coordinator(async job=>{job.total=1;await new Promise(r=>finish=r);});await f.s.start({id:1});await tick();
 const changes=f.changes.length;f.s.invalidate({silent:true,clear:true});assert.equal(f.s.get(1),null);assert.equal(f.changes.length,changes);finish();await tick();assert.equal(f.changes.length,changes);
 await f.s.start({id:1});await tick();finish();await f.s.settled(1);assert.equal(f.s.get(1).state,'completed');
});
test('preparation timeout releases the start queue before any network work',async()=>{
 const f=coordinator();f.env.prepare=()=>new Promise(()=>{});const request=f.s.start({id:1});await tick();f.advance(300001);await assert.rejects(request,/SCAN_PREPARATION_TIMEOUT/);assert.equal(f.s.get(1),null);
 f.env.prepare=async()=>({fingerprint:'new',providers:{}});await f.s.start({id:2});await f.s.settled(2);assert.equal(f.s.get(2).state,'blocked');
});

test('unavailable attachment inventory still renders and scans independently available links',async()=>{
 const f=runtime({apikey:''});f.c.browser.messages.listAttachments=async()=>{throw Error('decryption unavailable');};await f.s.display({id:7},f.message);await f.s.settled(1);
 assert.equal(f.s.get(1).state,'incomplete');assert.equal(f.stored.fixture.links[0].urlscan.status,'CLEAN');assert.equal(f.context.scanJob.errors,1);
});

test('a provider quota observation survives an adapter returning no result',async()=>{
 const f=runtime({apikey:'',urlscanApikey:'',virustotalApikey:'synthetic-vt'});
 f.c.browser.messages.listAttachments=async()=>[{partName:'1.2',name:'fixture.txt',size:4}];f.c.get_sha256_hash=async()=> 'a'.repeat(64);
 f.c.checkVirusTotal=async(hash,key,ctx)=>{ctx.event({provider:'virustotal',phase:'finish',state:'failed',httpStatus:429});return null;};
 await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.s.get(1).providers.virustotal.error,'rate_limited');assert.equal(f.s.get(1).state,'incomplete');
});

test('Hybrid polling keeps a partial malicious finding, finishes on terminal unknown and refreshes the same job',async()=>{
 const f=runtime({urlscanApikey:''});let clock=1000000,gets=0;
 f.c.Date=class extends Date{static now(){return clock;}};f.c.apiGateway.pause=async ms=>{clock+=ms;};
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{f.calls.push({url,method:options.method});return {status:200,json:async()=>options.method==='POST'?{id:'known-job',finished:false}:++gets===1?{id:'known-job',finished:false,verdict:'unknown',scanners:[{status:'malicious'},{status:'in-progress'}]}:{id:'known-job',finished:true,verdict:'unknown'}};};
 await f.s.display({id:7},f.message);await f.s.settled(1);assert.equal(f.s.get(1).state,'completed');assert.equal(f.stored.fixture.links[0].assessment.verdict,'malicious');assert.equal(f.stored.fixture.links[0].assessment.completion,'complete');assert.equal(f.stored.fixture.links[0].report.verdict,'unknown');assert.equal(f.stored.fixture.links[0].hybrid_verdict.status,'MALICIOUS');
 const before=gets;f.events.length=0;await f.s.request({messageId:1,operation:'refresh'},{});await f.s.settled(1);assert.ok(gets>before);assert.ok(f.events.some(e=>e.phase==='cache'&&e.provider==='hybridanalysis'&&e.verdict==='malicious'));assert.equal(f.calls.filter(c=>c.method==='POST').length,0);assert.equal(f.stored.fixture.links[0].assessment.verdict,'malicious');
 const restarted=runtime({urlscanApikey:''});Object.assign(restarted.stored,structuredClone(f.stored));restarted.c.apiGateway.fetchWithTimeout=f.c.apiGateway.fetchWithTimeout;
 await restarted.s.request({messageId:1,operation:'refresh'},{});await restarted.s.settled(1);assert.equal(restarted.stored.fixture.links[0].assessment.verdict,'malicious');assert.equal(f.calls.filter(c=>c.method==='POST').length,0);
});

test('capacity defers before preparation, preserves 200 active jobs and allows retry after completion (AVN-019)',async()=>{
 const finishes=new Map(),f=coordinator(job=>{job.total=1;return new Promise(resolve=>finishes.set(job.messageId,resolve));});
 let preparations=0;const prepare=f.env.prepare;f.env.prepare=async(...args)=>{preparations++;return prepare(...args);};
 const deferred=[];f.env.deferred=async(input,summary)=>deferred.push({messageId:input.id,...summary});
 for(let id=1;id<=200;id++)await f.s.start({id});
 const before=preparations,result=await f.s.start({id:201},{manual:true});
 assert.equal(result.state,'deferred');assert.equal(result.assessmentIncomplete,true);assert.equal(result.id,null);
 assert.equal(preparations,before);assert.equal(f.s.get(201),null);assert.equal(deferred[0].messageId,201);
 for(let id=1;id<=200;id++)assert.equal(f.s.get(id).state,'running');
 const original=f.s.get(1).id;assert.equal((await f.s.start({id:1})).id,original,'reuse remains available at capacity');
 finishes.get(1)();await f.s.settled(1);
 await f.s.start({id:201},{manual:true});assert.equal(f.s.get(1),null);assert.equal(f.s.get(201).state,'running');
 await tick();for(const finish of finishes.values())finish();await Promise.all(Array.from({length:200},(_,i)=>f.s.settled(i+2)));
});

test('invalidation during preparation admits no stale job or provider work',async()=>{
 const f=coordinator();let release,started=0;f.env.run=async()=>{started++;};
 f.env.prepare=()=>new Promise(resolve=>release=resolve);
 const request=f.s.start({id:1});await tick();f.s.invalidate({clear:true});
 release({fingerprint:'old',providers:{}});await assert.rejects(request,/SCAN_CANCELLED/);
 assert.equal(f.s.get(1),null);assert.equal(started,0);assert.equal(f.changes.length,0);
});

test('renewing a manual view does not bypass message, context or consent checks',async()=>{
 const f=runtime({scanMode:'manual'});
 await assert.rejects(f.s.request({messageId:1,contextToken:'expired-context'},{tab:{id:7}}),/MESSAGE_CONTEXT_CHANGED/);
 assert.equal(f.calls.length,0);
 await assert.rejects(f.s.request({messageId:2,contextToken:'context'},{tab:{id:7}}),/MESSAGE_CONTEXT_CHANGED/);
 assert.equal(f.calls.length,0);
 f.c.typedError=code=>Object.assign(Error(code),{code});f.c.EXTERNAL_ANALYSIS_DISABLED='EXTERNAL_ANALYSIS_DISABLED';f.c.msg=key=>key;
 f.settings.externalAnalysisConsent=false;
 await assert.rejects(f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}}),/EXTERNAL_ANALYSIS_DISABLED/);
 assert.equal(f.calls.length,0);
});

test('later resources retain an earlier provider failure in the final summary',async()=>{
 const f=runtime({scanMode:'manual',apikey:'',urlscanApikey:'',urlhausApikey:'synthetic-urlhaus'});
 f.c.extractUrls=()=>Array.from({length:5},(_,i)=>`https://resource-${i}.example.invalid/path`);
 const checked=[];
 f.c.checkURLhaus=async domain=>{checked.push(domain);return domain.startsWith('resource-0.')?null:false;};
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});
 await f.s.settled(1);
 const summary=f.s.get(1);
 assert.equal(checked.length,5);
 assert.equal(summary.completed,5);
 assert.equal(summary.state,'incomplete');
 assert.equal(summary.providers.urlhaus.state,'failed');
 assert.equal(summary.providers.urlhaus.error,'no_result');
 assert.equal(f.c.readOccurrenceMetadata(f.stored.fixture,'test-runtime',1).scanJobMeta.providers.urlhaus.state,'failed');
 f.c.checkURLhaus=async()=>false;
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});
 await f.s.settled(1);
 assert.equal(f.s.get(1).state,'completed','a new explicit run can recover');
 assert.equal(f.s.get(1).providers.urlhaus.state,'checked');
 assert.equal(f.s.get(1).providers.urlhaus.error,undefined);
});

test('Hybrid quick-scan retrieval uses response id when submission and job references differ',async()=>{
 const f=runtime({urlscanApikey:''}),sha='ab'.repeat(32);
 Object.assign(f.stored.fixture.links[0],{hybrid_sha256:sha,hybrid_quick_scan_id:'quick-reference',hybrid_submission_id:'submission-reference',hybrid_job_id:'sandbox-reference'});
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{
  f.calls.push({url,method:options.method});
  if(options.method==='POST')return {status:200,json:async()=>({id:'quick-reference',submission_id:'submission-reference',job_id:'sandbox-reference',sha256:sha,finished:false})};
  if(url.endsWith('/overview/'+sha))return {status:404,json:async()=>({})};
  if(url.endsWith('/quick-scan/quick-reference'))return {status:200,json:async()=>({id:'quick-reference',sha256:sha,finished:true,verdict:'clean'})};
  return {status:403,json:async()=>({})};
 };
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.s.get(1).state,'completed');
 assert.ok(f.calls.some(call=>call.url.endsWith('/quick-scan/quick-reference')));
 assert.ok(!f.calls.some(call=>/quick-scan\/(submission-reference|sandbox-reference)$/.test(call.url)));
 assert.equal(f.stored.fixture.links[0].hybrid_quick_scan_id,'quick-reference');
 assert.equal(f.stored.fixture.links[0].hybrid_submission_id,'submission-reference');
});

function urlscanRuntime(){
 const f=runtime({apikey:''});let now=1000000;
 f.c.Date=class extends Date{static now(){return now;}};f.c.apiGateway.pause=async ms=>{now+=ms;};
 f.c.tierAtLeast=()=>true;f.c.requireHostPermission=async()=>{};f.c.assertExternalAnalysisAllowed=()=>{};f.c.Logger={error(){},warn(){}};
 f.c.uiText=(key,fallback)=>fallback;f.c.msg=key=>key;f.c.addReason=(array,key,text)=>array.push(text);
 vm.runInContext(fs.readFileSync('providers.js','utf8'),f.c);
 return {...f,now:()=>now};
}
test('fresh urlscan waits thirty seconds and retrieves a later result using only its accepted UUID',async()=>{
 const f=urlscanRuntime();const requests=[];
 f.c.setTimeout=(fn,ms)=>{f.c.apiGateway.pause(ms).then(fn);return 0;};
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{requests.push({url,method:options.method,at:f.now()-1000000});return {ok:true,status:options.method==='POST'||f.now()>=1045000?200:404,json:async()=>options.method==='POST'?{uuid:'accepted-job'}:{task:{uuid:'accepted-job'},verdicts:{overall:{malicious:false}}}};};
 const result = await f.c.checkUrlscanIo('https://example.invalid/target','synthetic');
 assert.equal(requests[1].at,30000);assert.ok(requests.at(-1).at>=45000);assert.equal(requests.filter(r=>r.method==='POST').length,1);
 assert.ok(requests.filter(r=>r.method==='GET').every(r=>r.url.endsWith('/accepted-job/')));assert.equal(result.status,'CLEAN');
});
test('unfinished HTTP 200 stays pending until a final result and retains earlier malicious evidence',async()=>{
 const f=urlscanRuntime(); f.stored.fixture.links[0].urlscan.uuid='partial-job';let gets=0;
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>({ok:true,status:200,json:async()=>options.method==='POST'?{uuid:'partial-job'}:{task:{uuid:'partial-job'},finished:++gets>1,verdicts:{overall:{malicious:gets===1}}}});
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 assert.equal(gets,2);const saved=f.stored.fixture.links[0].urlscan;
 assert.equal(saved.assessment.verdict,'malicious');assert.equal(saved.assessment.completion,'complete');assert.equal(saved.status,'MALICIOUS');assert.equal(f.s.get(1).pending,false);
});
test('unfinished HTTP 200 times out with its partial findings and remains resumable without a POST',async()=>{
 const f=urlscanRuntime(); f.stored.fixture.links[0].urlscan.uuid='pending-job';const requests=[];
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{requests.push(options.method);return {ok:true,status:200,json:async()=>options.method==='POST'?{uuid:'pending-job'}:{task:{uuid:'pending-job'},finished:false,verdicts:{overall:{malicious:true}}}};};
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 assert.equal(f.s.get(1).state,'pending');assert.equal(f.s.get(1).assessmentIncomplete,true);
 assert.equal(f.stored.fixture.links[0].urlscan.assessment.verdict,'malicious');assert.equal(f.stored.fixture.links[0].urlscan.status,'TIMEOUT');assert.ok(f.now()<=1090000);
 await f.s.request({messageId:1,operation:'refresh'},{tab:{id:7}});await f.s.settled(1);assert.equal(requests.filter(x=>x==='POST').length,0);
});
test('deleted urlscan result is terminal and an ordinary recheck does not resubmit it',async()=>{
 const f=urlscanRuntime(); f.stored.fixture.links[0].urlscan.uuid='deleted-job';const requests=[];
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{requests.push(options.method);return {ok:options.method==='POST',status:options.method==='POST'?200:410,json:async()=>({uuid:'deleted-job'})};};
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 const saved=f.stored.fixture.links[0].urlscan;assert.equal(saved.errorCode,'result_gone');assert.equal(saved.terminal,true);assert.equal(saved.uuid,'deleted-job');assert.equal(f.s.get(1).pending,false);
 await f.s.request({messageId:1,operation:'refresh'},{tab:{id:7}});await f.s.settled(1);
 await f.s.display({id:7},f.message);await f.s.settled(1);assert.deepEqual(requests,['GET']);assert.equal(f.s.get(1).providers.urlscan.error,'result_gone');
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);assert.equal(requests.filter(x=>x==='POST').length,0);
});
for(const stage of ['file','hash'])test('timed out '+stage+' preparation cannot mutate a later context binding',async()=>{
 const f=runtime({apikey:'',urlscanApikey:'',scanMode:'manual'});let now=1000000,release;const timers=[];
 f.c.Date=class extends Date{static now(){return now;}};f.c.setTimeout=(fn,ms)=>{const timer={fn,ms};timers.push(timer);return timer;};f.c.clearTimeout=()=>{};
 f.c.browser.messages.listAttachments=async()=>[{partName:'1.2',name:'fixture.txt',size:4}];
 f.c.browser.messages.getAttachmentFile=async()=>stage==='file'?await new Promise(r=>release=r):new Blob(['old']);
 f.c.get_sha256_hash=async()=>stage==='hash'?await new Promise(r=>release=r):'a'.repeat(64);
 const bindings=[];f.context.forAttachment=(...args)=>{bindings.push(args);return {event(){}};};
 const request=f.s.request({messageId:1},{tab:{id:7}});const rejected=assert.rejects(request,/SCAN_PREPARATION_TIMEOUT/);while(!release)await tick();now+=300001;timers.find(t=>t.ms===300000).fn();await rejected;
 f.c.browser.messages.getAttachmentFile=async()=>new Blob(['new']);f.c.get_sha256_hash=async()=> 'b'.repeat(64);
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);assert.equal(bindings.length,1);assert.equal(bindings[0][2],'b'.repeat(64));
 release(stage==='file'?new Blob(['old']):'a'.repeat(64));for(let i=0;i<8;i++)await tick();assert.equal(bindings.length,1);assert.equal(bindings[0][2],'b'.repeat(64));
});
test('invalidation rejects an outstanding attachment preparation immediately and discards its late result',async()=>{
 const f=runtime({apikey:'',urlscanApikey:'',scanMode:'manual'});let release;const bindings=[];
 f.c.browser.messages.listAttachments=async()=>[{partName:'1.2',name:'fixture.txt',size:4}];f.c.browser.messages.getAttachmentFile=()=>new Promise(r=>release=r);f.c.get_sha256_hash=async()=> 'a'.repeat(64);f.context.forAttachment=(...args)=>bindings.push(args);
 const request=f.s.request({messageId:1},{tab:{id:7}}),rejected=assert.rejects(request,/SCAN_CANCELLED/);while(!release)await tick();f.s.invalidate();await rejected;
 release(new Blob(['late']));for(let i=0;i<8;i++)await tick();assert.equal(bindings.length,0);assert.equal(f.calls.length,0);assert.equal(f.s.get(1),null);
});
for(const failure of [410,429,'network'])test('urlscan retains an observed partial finding after '+failure,async()=>{
 const f=urlscanRuntime(); f.stored.fixture.links[0].urlscan.uuid='retained-job';let gets=0;
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{
  if(options.method==='POST')return {ok:true,status:200,json:async()=>({uuid:'retained-job'})};
  gets++;if(gets===1)return {status:200,json:async()=>({task:{uuid:'retained-job'},finished:false,verdicts:{overall:{malicious:true}}})};
  if(failure==='network')throw Error('Synthetic network failure');
  return {status:failure,json:async()=>({})};
 };
 await f.s.request({messageId:1},{tab:{id:7}});await f.s.settled(1);
 const saved=f.stored.fixture.links[0].urlscan;assert.equal(saved.uuid,'retained-job');assert.equal(saved.assessment.verdict,'malicious');assert.equal(saved.assessment.completion,'failed');assert.equal(saved.status,'ERROR');
 assert.equal(f.s.get(1).pending,failure!==410);assert.equal(saved.errorCode,failure===410?'result_gone':failure===429?'rate_limited':'fetch_failed');
});
test('standalone urlscan polling rejects a foreign UUID without losing the earlier valid finding',async()=>{
 const f=urlscanRuntime();let calls=0;
 f.c.setTimeout=(fn,ms)=>{f.c.apiGateway.pause(ms).then(fn);return 0;};
 f.c.apiGateway.fetchWithTimeout=async()=>({status:200,json:async()=>++calls===1?{task:{uuid:'own-job'},finished:false,verdicts:{overall:{malicious:true}}}:{task:{uuid:'foreign-job'},finished:true,verdicts:{overall:{malicious:false}}}});
 const result=await f.c.pollUrlscanIoResult('own-job','synthetic-key');
 assert.equal(calls,2);assert.equal(result.errorCode,'resource_mismatch');assert.equal(result.status,'ERROR');assert.equal(result.assessment.verdict,'malicious');assert.equal(result.assessment.completion,'failed');assert.ok(!JSON.stringify(result).includes('foreign-job'));
});

test('pending urlscan polls close every attempt before the final verdict', async () => {
    const f = urlscanRuntime(), events = [];
    let calls = 0;
    f.c.setTimeout = (fn,ms) => { f.c.apiGateway.pause(ms).then(fn); return 0; };
    f.c.apiGateway.fetchWithTimeout = async (_,options) => {
        const pending = ++calls === 1;
        options.analysisContext.event({phase:'start'});
        options.analysisContext.event({phase:'finish',state:pending?'incomplete':'checked'});
        return {status:pending?404:200,json:async()=>({task:{uuid:'job'},finished:true,verdicts:{overall:{malicious:true}}})};
    };
    const result = await f.c.pollUrlscanIoResult('job','synthetic-key',{event:event=>events.push(event)});
    assert.equal(result.status,'MALICIOUS');
    assert.equal(events.filter(event=>event.phase==='finish').length,2);
    assert.equal(events.filter(event=>event.phase==='wait').length,2);
});

function linkRuntime(settings={}) {
 const f=runtime({submitUrlscan:true,submitHybrid:true,autoScanLinks:false,...settings});
 const url=f.full.parts[0].body;
 f.stored.fixture.links=[{url,state:'UNKNOWN'}];
 const sent=[];
 Object.assign(f.c,{Headers,activeProviderTransfers:new Set(),getAnalysisFull:async()=>f.full,
  messageUrlInventory:full=>[full.parts[0].body],get_sha256_hash:async()=> 'a'.repeat(64),
  transferEndpoints:{hybridanalysis:{link:'ha'},urlscan:{link:'us'}},
  persistUrlscanLinkResult:async(message,target,result)=>{f.stored.fixture.links[0].urlscan=result;},
  checkUrlscanIo:async(target,key,ctx,authorize)=>{
   const body=JSON.stringify({url:target});
   await authorize(body)('us',{body,headers:{'API-Key':key}});
   sent.push('us');await ctx.submitted('receipt');return {uuid:'receipt'};
  },
  handleUrlScan:async(target,key,ctx,authorize)=>{
   const body=new URLSearchParams({url:target});
   await authorize(body)('ha',{body,headers:{'api-key':'synthetic-ha'}});
   sent.push('ha');
   const report={id:'accepted',finished:true,verdict:'clean'};
   Object.assign(f.stored.fixture.links[0],{hybrid_quick_scan_id:'accepted',hybrid_submission_id:'accepted',hybrid_job_id:'accepted',hybrid_sha256:null,report});
   return report;
  }});
 return {...f,sent};
}
test('automatic and manual scans submit independently once per authorized service',async()=>{
 for(const manual of [true,false]){
  const f=linkRuntime();
  await f.s.start(f.message,{tabId:7,manual});await f.s.settled(1);
  assert.deepEqual(f.sent.sort(),['ha','us']);
  assert.equal(f.s.get(1).total,2);
  assert.equal(f.s.get(1).completed,2);
  assert.equal(f.stored.fixture.links[0].urlscan.status,'CLEAN');
  assert.equal(f.stored.fixture.links[0].state,'KNOWN');
  await f.s.start(f.message,{tabId:7,manual:true});await f.s.settled(1);
  assert.equal(f.sent.length,2);
 }
});
test('automatic transfers respect consent, scope, refresh and sensitive exclusions',async()=>{
 for(const settings of [{privacyTier:'balanced'},{externalAnalysisConsent:false},{scanMode:'approvedSenders'},{scanMode:'manual'}]){
  const f=linkRuntime(settings);await f.s.start(f.message,{tabId:7});await f.s.settled(1);assert.deepEqual(f.sent,[]);
 }
 const f=linkRuntime({submitHybrid:false});
 await f.s.start(f.message,{tabId:7,manual:true,refresh:true});await f.s.settled(1);assert.deepEqual(f.sent,[]);
 await f.s.start(f.message,{tabId:7,manual:true});await f.s.settled(1);assert.deepEqual(f.sent,['us']);
 for(const url of ['https://localhost/a','http://192.168.0.1/','https://user:pass@example.org/','https://example.org/%72eset','https://example.org/?access_token=x','https://example.org/#confirm','https://example.org/login'])assert.equal(f.s.sensitiveLink(url),true,url);
 assert.equal(f.s.sensitiveLink('https://example.org/articles?id=25'),false);
});

test('provider adapters bind both POST receipts and final reports to the same message link',async()=>{
 const f=linkRuntime(),target=f.full.parts[0].body;
 const background=fs.readFileSync('background.js','utf8');
 const block=(start,end)=>background.slice(background.indexOf(start),background.indexOf(end,background.indexOf(start)));
 Object.assign(f.c,{apikey_hybridanalysis:f.settings.apikey,providerEnabled:()=>true,tierAtLeast:()=>true,
  assertExternalAnalysisAllowed(){},requireHostPermission:async()=>{},messageReportOptions:()=>({}),
  sameAnalysisUrl:(a,b)=>a===b,extractUrlscanBrandNames:()=>[],addReason(){},Logger:console,uiText:(key,text)=>text,
  transferEndpoints:{hybridanalysis:{link:'https://hybrid-analysis.com/api/v2/quick-scan/url'},urlscan:{link:'https://urlscan.io/api/v1/scan/'}}});
 vm.runInContext([fs.readFileSync('providers.js','utf8'),
  block('function safeUrlscanReport','async function persistHybridLinkVerdict'),
  block('function transferUnassigned','async function savePopupHybridReport')].join('\n'),f.c);
 const posts=[];
 f.c.apiGateway.fetchWithTimeout=async(address,options)=>{
  if(options.method==='POST'){
   await options.authorizeTransfer(address,options);
   const ha=address.includes('hybrid-analysis');
   posts.push(ha?options.body.get('url'):JSON.parse(options.body).url);
   return {ok:true,status:200,json:async()=>ha?{id:'ha-1',finished:false}:{uuid:'us-1'}};
  }
  if(address.endsWith('/quick-scan/ha-1'))return {status:200,json:async()=>({finished:true,verdict:'clean',scanners:[{positives:1,total:70}]})};
  assert.ok(address.endsWith('/result/us-1/'));
  return {status:200,json:async()=>({task:{uuid:'us-1',url:target},verdicts:{overall:{malicious:true,score:99}}})};
 };
 await f.s.start(f.message,{tabId:7});await f.s.settled(1);
 const item=f.stored.fixture.links[0];
 assert.deepEqual(posts,[target,target]);
 assert.equal(item.urlscan.uuid,'us-1');
 assert.equal(item.hybrid_quick_scan_id,'ha-1');
 assert.equal(item.assessment.verdict,'suspicious');
 assert.equal(item.urlscan.status,'MALICIOUS');
 assert.equal(f.s.get(1).state,'completed');
});
test('revocation at dispatch and ambiguous failures do not trigger automatic resends',async()=>{
 for(const revoke of [true,false]){
  const f=linkRuntime({submitHybrid:false});
  let attempts=0;
  f.c.checkUrlscanIo=async(url,key,ctx,authorize)=>{
   const body=JSON.stringify({url});
   if(revoke)f.settings.submitUrlscan=false;
   await authorize(body)('us',{body,headers:{'API-Key':key}});
   attempts++;throw Error('response lost');
  };
  for(let i=0;i<2;i++){await f.s.start(f.message,{tabId:7,manual:true});await f.s.settled(1);}
  assert.equal(attempts,revoke?0:1);
 }
});

test('a confirmed quota refusal leaves a later explicit scan possible',async()=>{
 const f=linkRuntime({submitHybrid:false}),submit=f.c.checkUrlscanIo;
 f.c.checkUrlscanIo=async(url,key,ctx,authorize)=>{
  const body=JSON.stringify({url});
  await authorize(body)('us',{body,headers:{'API-Key':key}});
  return {status:'ERROR',httpStatus:429,errorCode:'rate_limited'};
 };
 await f.s.start(f.message,{tabId:7});await f.s.settled(1);
 assert.equal(f.s.get(1).providers.urlscan.error,'rate_limited');
 assert.equal(f.stored.fixture.links[0].autoAttempts.urlscan,undefined);
 f.c.checkUrlscanIo=submit;
 await f.s.start(f.message,{tabId:7,manual:true});await f.s.settled(1);
 assert.deepEqual(f.sent,['us']);
});
test('a message with only a reset link does not cause a provider submission',async()=>{
 const f=linkRuntime();
 f.full.parts[0].body='https://example.invalid/password/reset?token=redacted';
 f.stored.fixture.links[0].url=f.full.parts[0].body;
 for(const manual of [false,true]){
  await f.s.start(f.message,{tabId:7,manual});await f.s.settled(1);
  assert.equal(f.s.get(1).providers.urlscan.checks[0].reason,'transfer_approval');
  assert.equal(f.s.get(1).total,0);
 }
 assert.deepEqual(f.sent,[]);
});
test('a live-shaped Hybrid overview closes the URL receipt with a partial report, separate from hash checks',async()=>{
 const f=linkRuntime({submitUrlscan:false});
 const send=f.c.handleUrlScan;
 f.c.handleUrlScan=async(...args)=>{
  const data=await send(...args);
  const sha='ab'.repeat(32);
  Object.assign(f.stored.fixture.links[0],{hybrid_sha256:sha,state:'UPLOADED'});
  return {...data,sha256:sha,finished:false};
 };
 const scopes=[];
 f.c.apiGateway.fetchWithTimeout=async(url,options)=>{
  scopes.push(options.analysisContext.scopeOverride);
  return {status:200,json:async()=>({verdict:'no specific threat',multiscan_result:0,
   scanners_v2:{clean_dns:{status:'no-result'},vipre:{status:'no-result'},metadefender:{status:'clean'}}})};
 };
 await f.s.start(f.message,{tabId:7});await f.s.settled(1);
 const job=f.s.get(1);
 assert.equal(job.state,'incomplete');
 assert.equal(job.pending,false);
 assert.equal(f.stored.fixture.links[0].state,'KNOWN');
 assert.deepEqual(scopes,['report']);
 assert.ok(f.events.some(e=>e.provider==='hybridanalysis' && e.scope==='url' && e.phase==='assessment' && e.state==='incomplete'));
 assert.ok(!f.events.some(e=>e.scope==='hash'||e.scope==='file'));
});

test('three links with two providers yield six steps and one shared domain lookup',async()=>{
 const f=runtime({scanMode:'manual',apikey:'',urlhausApikey:'synthetic-urlhaus'});
 const urls=['a','b','c'].map(path=>'https://shared.example.invalid/'+path);
 f.stored.fixture.links=urls.map((url,i)=>({url,urlscan:{status:'SUBMITTED',uuid:'job-'+i}}));
 f.c.extractUrls=()=>urls;
 const progress=[];
 f.context.schedule=()=>{if(f.context.scanJob?.total)progress.push(f.context.scanJob);};
 let calls=0;
 f.c.checkURLhaus=async()=>{calls++;return false;};
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});
 await f.s.settled(1);
 const job=f.s.get(1);
 assert.equal(calls,1);
 assert.equal(f.calls.filter(call=>call.refresh).length,3);
 assert.equal(job.total,6);
 assert.equal(job.completed,6);
 assert.ok(progress.length>1);
 assert.ok(progress.every((x,i)=>x.total===6 && x.completed<7 && (!i || x.completed>=progress[i-1].completed)));
 assert.equal(new Set(job.steps.map(step=>step.resource)).size,3);
 assert.equal(job.steps.filter(step=>step.kind==='domain' && step.state==='checked').length,3);
 assert.doesNotMatch(JSON.stringify(job.steps),/shared.example/);
});

test('two link services and a hash-only attachment service count three eligible pairs',async()=>{
 const f=runtime({scanMode:'manual',apikey:'',virustotalApikey:'synthetic-vt',urlhausApikey:'synthetic-urlhaus'});
 f.c.browser.messages.listAttachments=async()=>[{partName:'1.2',name:'fixture.txt',size:4}];
 f.c.get_sha256_hash=async()=> 'a'.repeat(64);
 f.c.checkVirusTotal=async()=>({malicious:0,suspicious:0});
 f.c.checkURLhaus=async()=>false;
 await f.s.request({messageId:1,contextToken:'context'},{tab:{id:7}});
 await f.s.settled(1);
 const job=f.s.get(1);
 assert.equal(job.total,3);
 assert.equal(job.completed,3);
 assert.deepEqual(Array.from(job.steps,s=>s.kind).sort(),['domain','hash','url']);
});

test('queue retry refreshes only the original report and checks consent and target again',async()=>{
 const f=runtime();
 f.context.linkResource=()=> 'link:0';
 f.context.linkTarget=()=>f.stored.fixture.links[0].url;
 f.c.ThundyQueue={digest:async value=>JSON.stringify(value)};
 const row={provider:'urlscan',kind:'report',id:'retry-one',refs:['link:0'],target:JSON.stringify([f.context.linkTarget()])};
 const resume=()=>f.s.start(f.message,{retry:row,manual:false,refresh:true});
 await resume();
 await f.s.settled(1);
 assert.deepEqual(f.calls,[{uuid:'urlscan-job',refresh:true,provider:'urlscan'}]);
 f.settings.externalAnalysisConsent=false;
 await assert.rejects(resume,/QUEUE_POLICY/);
 f.settings.externalAnalysisConsent=true;
 f.context.linkTarget=()=> 'https://other.invalid';
 await assert.rejects(resume,/QUEUE_SOURCE/);
 assert.equal(f.calls.length,1);
});
