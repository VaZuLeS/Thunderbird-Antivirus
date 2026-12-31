const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');
const source=(fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('analysis_status.js','utf8'));
function model(){const c=vm.createContext({URL,Date});vm.runInContext(source+'\nglobalThis.analysis=ThundyAnalysis;',c);return c.analysis;}
test('malformed stored rows and resource collections do not hide valid provider history',()=>{
 const a=model();
 const rows=a.providers.map(provider=>({provider,scope:'report',state:'checked',verdict:'malicious',responses:1,observedAt:12}));
 const stored={schemaVersion:2,rows:[null,7,[],...rows]},record={attachments:{unexpected:true},links:[null],analysisStatus:stored},before=JSON.stringify(record);
 const restored=a.create(stored);assert.equal(restored.data.rows.length,5);assert.equal(restored.data.sourceDataIncomplete,true);
 const history=a.history(record);assert.equal(history.rows.length,5);assert.equal(history.sourceDataIncomplete,true);
 assert.ok(history.rows.every(row=>row.verdict==='malicious'&&row.resource===null));assert.equal(JSON.stringify(record),before);
});

test('responses without a verdict and current authorization remain distinct in both six-language views',()=>{
 const a=model();
 for(const lang of ['en','de','fr','es','it','pl'])for(const serialized of [false,true]){
  const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message);
  for(const provider of a.providers){
   const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>');
   try{
    const data={local:{state:'checked'},rows:[null,{provider,scope:'url',resource:null,state:'received',verdict:'unknown',source:'remote',responses:1,failures:1}],availability:{[provider]:'authorization'}};
    const c=vm.createContext({document:dom.window.document,URL,Date,data,labels});
    if(!serialized)vm.runInContext(source,c);
    const render=()=>vm.runInContext(serialized?'('+a.render.toString()+')(data,labels)':'ThundyAnalysis.render(data,labels);',c);
    render();let root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
    assert.equal(root.querySelector('.phase').textContent,catalog.analysisModeResponsesFailed.message);
    assert.ok(root.textContent.includes(catalog.analysisStoredDataIncomplete.message));
    const entry=root.querySelector('[data-provider="'+provider+'"]');
    assert.ok(entry.textContent.includes(catalog.analysisCurrentAvailability.message+': '+catalog.analysisReason_authorization.message));
    assert.equal(entry.querySelector('.service-results').textContent,catalog.analysisVerdict_unknown.message);
    assert.ok(entry.textContent.includes(catalog.analysisModeResponsesFailed.message));
    assert.ok(!entry.textContent.includes(catalog.analysisPartial.message));
    data.rows=data.rows.slice(1);data.rows[0].failures=0;render();
    assert.equal(root.querySelector('.phase').textContent,catalog.analysisModeResponses.message);
    data.rows[0].verdict='malicious';data.rows[0].failures=1;render();
    assert.equal(root.querySelector('.phase').textContent,catalog.analysisModePartial.message);
   }finally{dom.window.close();}
  }
 }
});
test('partial and failed local input survive storage and render in all six languages with live updates',()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>');
  try{
   const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(key=>catalog[key]?.message || 'MISSING:'+key);
   const m=c.a.create({schemaVersion:2,local:{state:'incomplete',reason:'decryption_unavailable',observedAt:123},rows:[]});
   assert.equal(m.data.local.state,'incomplete');assert.equal(m.data.local.observedAt,123);
   const host=c.a.render(m.data,labels);assert.ok(host.shadowRoot.textContent.includes(catalog.analysisLocalIncomplete.message));
   assert.ok(!host.shadowRoot.textContent.includes(catalog.analysisLocalChecked.message));
   m.data.local.state='failed';c.a.render(m.data,labels);
   assert.ok(host.shadowRoot.textContent.includes(catalog.analysisLocalUnavailable.message));
   assert.ok(host.shadowRoot.querySelector('.live').textContent.includes(catalog.analysisLocalUnavailable.message));
   m.data.local.state='checked';c.a.render(m.data,labels);
   assert.ok(host.shadowRoot.textContent.includes(catalog.analysisLocalChecked.message));
   assert.ok(!host.shadowRoot.textContent.includes('MISSING:'));
  }finally{dom.window.close();}
 }
});
test('all five services classify actual responses, submission is separate from completed analysis',()=>{
 const a=model();for(const [url,method,data,provider,scope,state] of [
 ['https://hybrid-analysis.com/api/v2/overview/hash','GET',{verdict:'malicious'},'hybridanalysis','hash','checked'],
 ['https://hybrid-analysis.com/api/v2/quick-scan/file','POST',{job_id:'job'},'hybridanalysis','file','submitted'],
 ['https://www.virustotal.com/api/v3/files/hash','GET',{data:{attributes:{last_analysis_stats:{malicious:0}}}},'virustotal','hash','checked'],
 ['https://urlhaus-api.abuse.ch/v1/host/','POST',{query_status:'no_results'},'urlhaus','domain','checked'],
 ['https://api.abuseipdb.com/api/v2/check','GET',{data:{abuseConfidenceScore:90}},'abuseipdb','ip','checked'],
 ['https://urlscan.io/api/v1/scan/','POST',{uuid:'id'},'urlscan','url','submitted'],
 ['https://urlscan.io/api/v1/result/id/','GET',{verdicts:{overall:{malicious:false}}},'urlscan','url','checked'],
 ]){const spec=a.spec(url,method);assert.equal(spec.provider,provider);assert.equal(spec.scope,scope);assert.equal(a.response(spec,200,data).state,state)}
 assert.equal(a.response({provider:'urlscan'},200,{verdicts:{overall:{}}}).state,'received');
 assert.equal(a.response({provider:'hybridanalysis',scope:'file'},200,{}).state,'failed');
 assert.equal(a.spec('https://virustotal.com.attacker.invalid/x'),null);
});
test('API verdicts and provenance are visible for every provider in popup and serialized message cards',()=>{
 const a=model(),m=a.create();
 const cases=[
  ['hybridanalysis','report',{state:'COMPLETE',verdict:'malicious'},'malicious'],
  ['virustotal','hash',{data:{attributes:{last_analysis_stats:{malicious:0,suspicious:0}}}},'none'],
  ['urlhaus','domain',{query_status:'ok',url_count:1},'malicious'],
  ['abuseipdb','ip',{data:{abuseConfidenceScore:90}},'malicious'],
  ['urlscan','url',{uuid:'queued'},'unknown']
 ];
 for(const [provider,scope,data] of cases){const spec={provider,scope,resource:'message'};m.event({...spec,phase:'start'});m.event({...spec,phase:'finish',...a.response(spec,200,data),responded:true,observedAt:100});}
 // A second unresolved observation must remain visible beside a no-detection result.
 m.event({provider:'virustotal',scope:'ip',resource:'link:0',phase:'finish',state:'failed',verdict:'unknown',responded:true,observedAt:100});
 for(const lang of ['en','de','fr','es','it','pl'])for(const serialized of [false,true]){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>');
  try{
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message),before=JSON.stringify(m.data);
   const c=vm.createContext({document:dom.window.document,URL,Date,labels,data:m.data});
   vm.runInContext(serialized ? '('+a.render.toString()+')(data,labels)' : source+'\nThundyAnalysis.render(data,labels);',c);
   const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
   for(const [provider,,,verdict] of cases){
    const entry=root.querySelector('[data-provider="'+provider+'"]');assert.ok(entry);
    assert.ok(entry.querySelector('.service-results').textContent.includes(catalog['analysisVerdict_'+verdict].message));
    assert.ok(entry.querySelector('.service-origin').textContent.includes(catalog.analysisSource_remote.message));
   }
   const vt=root.querySelector('[data-provider="virustotal"]');assert.ok(vt.querySelector('.service-results').textContent.includes(catalog.analysisVerdict_unknown.message));
   assert.equal(root.querySelectorAll('.services details[open]').length,0);
   assert.equal(JSON.stringify(m.data),before);
  }finally{dom.window.close();}
 }
});
test('failed and unrecognized API responses remain visibly unknown for all five services',()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),labels=a.labels(k=>catalog[k]?.message);
 for(const status of [200,401,429,500]){
  const m=a.create();
  for(const provider of a.providers){const spec={provider,scope:'report',resource:'message'};m.event({...spec,phase:'start'});m.event({...spec,phase:'finish',...a.response(spec,status,{}),responded:true,observedAt:100});}
  const dom=new JSDOM('<html><body data-thundy-analysis-view="expert"></body></html>');
  try{
   const c=vm.createContext({document:dom.window.document,URL,Date,data:m.data,labels});vm.runInContext(source+'\nThundyAnalysis.render(data,labels);',c);
   const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
   for(const provider of a.providers){const entry=root.querySelector('[data-provider="'+provider+'"]');
    assert.equal(entry.querySelector('.service-results').textContent,catalog.analysisVerdict_unknown.message);
    assert.ok(entry.querySelector('.service-status').textContent.includes(catalog[status===200&&!['hybridanalysis','urlscan'].includes(provider)?'analysisState_received':'analysisState_failed'].message));
   }
  }finally{dom.window.close();}
 }
});
test('failed refresh and cache hits never freshen an older finding; mixed outcomes retain warning',()=>{
 const a=model(),m=a.create();
 const base={provider:'urlhaus',scope:'domain'};m.event({...base,phase:'start'});m.event({...base,phase:'finish',state:'checked',verdict:'malicious',observedAt:100,responded:true});
 m.event({...base,phase:'start'});m.event({...base,phase:'finish',state:'failed',verdict:'unknown',observedAt:200,responded:true});
 m.event({...base,phase:'cache',state:'checked',verdict:'none',observedAt:50});
 const r=m.data.rows[0];assert.equal(r.observedAt,100);assert.equal(r.findingAt,100);assert.equal(r.verdict,'malicious');assert.equal(r.failures,1);assert.equal(r.source,'cache');
 assert.equal(a.create(JSON.parse(JSON.stringify(m.data))).data.rows[0].source,'stored');
 const pending=a.create({schemaVersion:1,rows:[{provider:'urlscan',scope:'url',state:'running',verdict:'unknown'}]});assert.equal(pending.data.rows[0].state,'incomplete');assert.equal(pending.data.rows[0].responses,0);
});
test('legacy data proves only actual provider records, never an API key or a local hash',()=>{
 const a=model();assert.equal(a.legacy({attachments:[{state:'MANUAL_CHECK_PENDING',hybrid_sha256:'hash'}],apikey:'key'}).rows.length,0);
 const d=a.legacy({attachments:[{state:'UPLOADED',created:new Date(),virustotal_stats:{malicious:1}}]});assert.equal(d.rows.length,2);assert.equal(d.rows[0].state,'submitted');assert.equal(d.rows[0].observedAt,null);assert.equal(d.rows[1].verdict,'malicious');assert.equal(d.rows[1].source,'stored');
 assert.doesNotThrow(()=>a.create({schemaVersion:1,rows:{}}));
});
test('same renderer shows local, mixed, errors and all service names in all six languages',()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
 const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"><div id="analysisSourceMount"></div></body></html>');try{
 const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json'));const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);const labels=c.a.labels(key=>catalog[key]?.message||'MISSING:'+key);
 c.a.render({local:{state:'checked'},rows:[],availability:{}},labels);let root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.ok(root.textContent.includes(catalog.analysisLocal.message));
 for(const brand of ['Hybrid Analysis','VirusTotal','URLhaus','AbuseIPDB','urlscan.io'])assert.ok(root.textContent.includes(brand));
 const m=c.a.create();m.data.local.state='checked';m.event({provider:'hybridanalysis',scope:'report',phase:'cache',state:'checked',verdict:'malicious',observedAt:123});
 c.a.render(m.data,labels);root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.ok(root.textContent.includes(catalog.analysisMixed.message));assert.ok(root.textContent.includes(catalog.analysisSource_cache.message));assert.ok(root.textContent.includes(catalog.analysisVerdict_malicious.message));assert.ok(!root.textContent.includes('MISSING:'));
 dom.window.document.documentElement.dataset.thundyAnalysisMessage='new';assert.equal(c.a.render({...m.data,messageId:'old'},labels),null);
 }finally{dom.window.close()}
 }
});
test('gateway observes every supported provider without transmitting observer metadata',async()=>{
 const c=vm.createContext({URL,Date,AbortController,setTimeout,clearTimeout,console,fetch:async(_u,options)=>{assert.equal(options.analysisContext,undefined);return {status:200,ok:true,json:async()=>({verdict:'no specific threat'})}}});vm.runInContext(source+'\n'+fs.readFileSync('api_gateway.js','utf8')+'\nglobalThis.a=ThundyAnalysis;globalThis.gateway=apiGateway;',c);
 const m=c.a.create(),ctx={event:e=>m.event(e)};await c.gateway.fetchWithTimeout('https://hybrid-analysis.com/api/v2/overview/hash',{analysisContext:ctx});assert.equal(m.data.rows[0].state,'checked');assert.equal(m.data.rows[0].source,'remote');
 c.fetch=async()=>{throw new Error('offline')};await assert.rejects(c.gateway.fetchWithTimeout('https://urlhaus-api.abuse.ch/v1/host/',{analysisContext:ctx}));assert.equal(m.data.rows[1].state,'failed');assert.equal(m.data.rows[1].responses,0);
});

test('first external request, submission, loss and failure are visible in the headline before any usable result',()=>{
 const catalog=JSON.parse(fs.readFileSync('_locales/de/messages.json'));
 const dom=new JSDOM('<html lang="de"><body data-thundy-analysis-view="expert"></body></html>');
 try{
 const c=vm.createContext({URL,Date,document:dom.window.document});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
 const labels=c.a.labels(key=>catalog[key].message),m=c.a.create();m.data.local.state='checked';
 m.event({provider:'urlscan',scope:'url',resource:'link:0',phase:'start'});
 const check=key=>{c.a.render(m.data,labels);const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.ok(root.querySelector('.mode').textContent.includes(catalog.analysisMixed.message));assert.ok(root.querySelector('.phase').textContent.includes(catalog[key].message));};
 check('analysisModeRunning');m.event({provider:'urlscan',scope:'url',resource:'link:0',phase:'finish',state:'submitted',verdict:'unknown',responded:true,observedAt:100});check('analysisModeSubmitted');
 m.event({provider:'urlscan',scope:'url',resource:'link:0',phase:'start'});m.event({provider:'urlscan',scope:'url',resource:'link:0',phase:'finish',state:'failed',verdict:'unknown',responded:false});check('analysisModeResponsesFailed');
 const restarted=c.a.create({schemaVersion:2,local:{state:'checked'},rows:[{provider:'urlscan',scope:'url',resource:'link:0',state:'running'}]});c.a.render(restarted.data,labels);assert.ok(dom.window.document.getElementById('thundy-analysis-status').shadowRoot.querySelector('.phase').textContent.includes(catalog.analysisModeIncomplete.message));
 }finally{dom.window.close()}
});

test('resource histories stay separate, schema-1 summaries survive and invalid or excessive references do not hide limits',()=>{
 const a=model(),m=a.create({schemaVersion:1,rows:[{provider:'hybridanalysis',scope:'hash',state:'checked',verdict:'malicious',observedAt:20,responses:1}]});
 for(const [resource,verdict,time] of [['attachment:1.2','none',100],['attachment:1.3','suspicious',200],['link:0','none',300],['link:1','malicious',400]])m.event({provider:'hybridanalysis',scope:'hash',resource,phase:'cache',state:'checked',verdict,observedAt:time});
 const loaded=a.create(JSON.parse(JSON.stringify(m.data)));assert.equal(loaded.data.schemaVersion,2);assert.equal(loaded.data.rows.length,5);assert.equal(loaded.data.rows.find(r=>r.resource===null).verdict,'malicious');assert.equal(loaded.data.rows.find(r=>r.resource==='attachment:1.2').verdict,'none');assert.equal(loaded.data.rows.find(r=>r.resource==='link:1').observedAt,400);
 assert.equal(m.event({provider:'hybridanalysis',scope:'hash',resource:'https://secret.invalid',phase:'start'}),false);
 for(let i=2;i<1300;i++)m.event({provider:'urlhaus',scope:'domain',resource:'link:'+i,phase:'start'});
 assert.equal(m.data.rows.length,1200);assert.equal(m.data.truncated,true);
});

test('source refresh preserves each open resource and keyboard focus, and announces changed external status only',()=>{
 const dom=new JSDOM('<html lang="en"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
 try{
 const c=vm.createContext({URL,Date,document:dom.window.document});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
 const catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),labels=c.a.labels(key=>catalog[key].message),m=c.a.create();m.data.local.state='checked';
 m.event({provider:'urlhaus',scope:'domain',resource:'link:0',phase:'start'});const data=()=>({...m.data,resourceLabels:{'link:0':'https://a.invalid/path','attachment:1.2':'same.txt (1.2)'}});
 const host=c.a.render(data(),labels),root=host.shadowRoot;
 const detail=root.querySelector('details');detail.open=true;detail.querySelector('summary').focus();const key=detail.dataset.key;
 m.event({provider:'urlhaus',scope:'domain',resource:'link:0',phase:'finish',state:'checked',verdict:'none',responded:true,observedAt:100});assert.equal(c.a.render(data(),labels),host);
 assert.equal(root.activeElement.dataset.focusKey,key);assert.equal(Array.from(root.querySelectorAll('details')).find(node=>node.dataset.key===key).open,true);assert.ok(root.querySelector('.live').textContent.includes(catalog.analysisModeResults.message));
 assert.ok(root.textContent.includes(catalog.analysisResourceNoExternal.message));assert.ok(root.textContent.includes(catalog.analysisResourceTarget.message));assert.ok(root.textContent.includes(catalog.analysisResourceLocal.message));
 const unchanged=root.querySelector('.live').textContent;c.a.render(data(),labels);assert.equal(root.querySelector('.live').textContent,unchanged);
 }finally{dom.window.close()}
});

test('unbound history retains source times and states without resource data or mutating originals',()=>{
 const a=model(),snapshot={schemaVersion:2,local:{state:'checked',observedAt:5},rows:[{provider:'hybridanalysis',scope:'report',resource:'attachment:1.2',state:'running',verdict:'malicious',responses:1,observedAt:10,findingAt:9}]};
 const record={analysisStatus:snapshot,analysisStatusByMessage:{7:snapshot},analysisSourceSnapshots:{saved:{snapshot}},attachments:[{partName:'1.2',attachment_name:'secret.txt',hybrid_sha256:'private-hash',report:{verdict:'suspicious'}}]};
 const original=JSON.stringify(record),history=a.history(record);
 assert.ok(history.rows.some(row=>row.state==='incomplete'&&row.observedAt===10&&row.findingAt===9));
 assert.ok(history.rows.every(row=>row.resource===null&&row.source==='stored'&&row.active===0));
 assert.ok(!JSON.stringify(history).includes('secret.txt'));assert.ok(!JSON.stringify(history).includes('private-hash'));assert.equal(JSON.stringify(record),original);
 assert.ok(a.history({...record,analysisStatus:null,analysisStatusLegacy:null,analysisStatusByMessage:{missing:null,7:snapshot}}).rows.some(row=>row.observedAt===10));
 const tooMany={analysisStatusByMessage:Object.fromEntries(Array.from({length:130},(_,i)=>[String(i),{schemaVersion:2,rows:[]}]))};
 assert.equal(a.history(tooMany).truncated,true);
});

test('all six views separate historical services from current verdicts and expose unsaved observations',()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
  try{
   const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(key=>catalog[key]?.message || 'MISSING:'+key);
   const history=c.a.history({analysisStatus:{schemaVersion:2,rows:c.a.providers.map(provider=>({provider,scope:'report',resource:'message',state:'checked',verdict:'malicious',responses:1,observedAt:10}))}});
   const data={local:{state:'checked'},rows:[],sourceHistory:history};const host=c.a.render(data,labels),root=host.shadowRoot;
   assert.equal(root.querySelector('.mode').textContent,catalog.analysisLocal.message);
   assert.equal(root.querySelector('.card').style.borderColor,'');
   const detail=root.querySelector('[data-key="unbound-history"]');
   for(const brand of ['Hybrid Analysis','VirusTotal','URLhaus','AbuseIPDB','urlscan.io'])assert.ok(detail.querySelector('summary').textContent.includes(brand));
   assert.ok(detail.textContent.includes(catalog.analysisHistoryWarning.message));
   detail.open=true;detail.querySelector('summary').focus();
   c.a.render({...data,sourcePersistenceFailed:true,reportArchiveBlocked:true},labels);
   assert.equal(root.querySelector('[data-key="unbound-history"]').open,true);assert.equal(root.activeElement.dataset.focusKey,'unbound-history');
   assert.ok(root.querySelector('.live').textContent.includes(catalog.analysisPersistenceFailed.message));assert.ok(root.textContent.includes(catalog.analysisReportArchiveBlocked.message));assert.ok(!root.textContent.includes('MISSING:'));
  }finally{dom.window.close();}
 }
});

test('serialized mail renderer can display history without module globals',()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 const dom=new JSDOM('<html lang="en"><body data-thundy-analysis-view="expert"></body></html>');
 try{
  const c=vm.createContext({document:dom.window.document,Date,labels:a.labels(key=>catalog[key]?.message),data:{local:{state:'checked'},rows:[],sourceHistory:{rows:[{provider:'urlscan',scope:'url',state:'submitted',verdict:'unknown',observedAt:100}]},reportArchiveBlocked:true}});
  vm.runInContext('('+a.render.toString()+')(data,labels)',c);
  const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
  assert.equal(root.querySelector('[data-key="unbound-history"] summary').textContent,catalog.analysisHistoryTitle.message+' · urlscan.io');
  assert.ok(root.textContent.includes(catalog.analysisHistoryWarning.message));
 }finally{dom.window.close();}
});


test('archived protocol payloads appear only as unbound historical observations',()=>{
 const a=model();const record={analysisReportArchive:{schemaVersion:1,entries:[{kind:'attachment',slot:0,resource:{partName:'1.2',attachment_name:'private.bin',hybrid_sha256:'private-hash',report:{state:'COMPLETE',verdict:'malicious'},report_fetched_at:'2026-10-02T08:00:00Z',virustotal_stats:{malicious:2}}}]}};
 const history=a.history(record);assert.equal(history.rows.length,2);assert.ok(history.rows.every(row=>row.resource===null&&row.source==='stored'));
 assert.ok(history.rows.some(row=>row.observedAt===Date.parse('2026-10-02T08:00:00Z')));assert.ok(!JSON.stringify(history).includes('private.bin'));assert.ok(!JSON.stringify(history).includes('private-hash'));
 assert.equal(a.create().data.rows.length,0);
});

test('all normalized history rows remain reachable and late warnings stay historical in all six languages',()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
  try{
   const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(key=>catalog[key]?.message || 'MISSING:'+key);
   const rows=Array.from({length:1200},(_,i)=>({provider:'urlhaus',scope:'domain',state:'checked',source:'stored',verdict:i===1199?'malicious':'none',resource:null,observedAt:1000+i,findingAt:1000+i}));
   const data={local:{state:'checked'},rows:[],sourceHistory:{rows,truncated:false}},original=JSON.stringify(data);
   const host=c.a.render(data,labels),root=host.shadowRoot,history=root.querySelector('[data-key="unbound-history"]');history.open=true;
   assert.ok(history.querySelector('summary').textContent.includes(catalog.analysisHistoryFlagged.message));assert.equal(root.querySelector('.card').style.borderColor,'');assert.equal(root.querySelector('.mode').textContent,catalog.analysisLocal.message);
   const seen=[];
   for(let page=0;page<40;page++){
    const items=history.querySelectorAll('.history-entries li');assert.equal(items.length,30);seen.push(...Array.from(items,item=>item.dataset.focusKey));
    const next=history.querySelector('[data-focus-key="history-next"]');assert.equal(next.disabled,page===39);if(!next.disabled)next.click();
   }
   assert.equal(new Set(seen).size,1200);assert.ok(history.textContent.includes(catalog.analysisVerdict_malicious.message));assert.ok(root.querySelector('.live').textContent.includes('1171–1200 / 1200'));
   const previous=history.querySelector('[data-focus-key="history-previous"]');previous.click();assert.equal(host.dataset.historyPage,'38');previous.focus();
   c.a.render(data,labels);assert.equal(host.dataset.historyPage,'38');assert.equal(root.activeElement.dataset.focusKey,'history-previous');assert.equal(root.querySelector('[data-key="unbound-history"]').open,true);
   root.querySelector('[data-focus-key="history-find-warning"]').click();assert.equal(host.dataset.historyPage,'39');assert.equal(root.activeElement.dataset.historyWarning,'true');
   c.a.render(data,labels);assert.equal(root.activeElement.dataset.historyWarning,'true');
   c.a.render({...data,sourceHistory:{rows:rows.slice(0,1),truncated:false}},labels);assert.equal(host.dataset.historyPage,'0');assert.equal(root.querySelectorAll('.history-entries li').length,1);assert.equal(root.activeElement.dataset.focusKey,'unbound-history');
   assert.equal(JSON.stringify(data),original);assert.ok(!root.textContent.includes('MISSING:'));
  }finally{dom.window.close();}
 }
});

test('serialized history navigation needs no module globals and keeps projection limits distinct from pages',()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 const dom=new JSDOM('<html lang="en"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
 try{
  const rows=Array.from({length:1201},(_,i)=>({provider:'urlscan',scope:'url',state:'submitted',verdict:i===1199?'suspicious':'unknown',observedAt:i}));
  const c=vm.createContext({document:dom.window.document,Date,labels:a.labels(key=>catalog[key]?.message),data:{local:{state:'checked'},rows:[],sourceHistory:{rows,truncated:false}}});
  vm.runInContext('('+a.render.toString()+')(data,labels)',c);
  const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
  assert.ok(root.textContent.includes(catalog.analysisTruncated.message));root.querySelector('[data-key="unbound-history"]').open=true;
  root.querySelector('[data-focus-key="history-find-warning"]').click();assert.equal(root.querySelectorAll('.history-entries li').length,30);assert.ok(root.querySelector('.history-range').textContent.includes('1200 / 1200'));assert.ok(root.textContent.includes(catalog.analysisVerdict_suspicious.message));assert.equal(root.querySelector('.card').style.borderColor,'');
 }finally{dom.window.close();}
});

test('current details format only on disclosure and preserve rendered times, focus and idempotent reopen in six languages',async()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
  try{
   let formats=0;class CountedDate extends Date{toLocaleString(...args){formats++;return super.toLocaleString(...args);}}
   const c=vm.createContext({document:dom.window.document,URL,Date:CountedDate});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(key=>catalog[key]?.message || 'MISSING:'+key);
   const oldTime=Date.parse('2026-10-01T08:00:00Z'),newTime=Date.parse('2026-11-01T12:00:00Z');
   const data={local:{state:'checked'},rows:[{provider:'hybridanalysis',scope:'report',resource:'message',source:'stored',state:'checked',verdict:'none',findingAt:oldTime,observedAt:oldTime,attemptedAt:oldTime}]};
   const host=c.a.render(data,labels),root=host.shadowRoot;let entry=root.querySelector('[data-key="hybridanalysis:report:message"]');
   assert.equal(formats,1);assert.equal(entry.querySelectorAll('p,small').length,0);
   data.rows[0].observedAt=newTime;data.rows[0].findingAt=newTime;data.rows[0].verdict='malicious';
   const toggle=async open=>{const changed=new Promise(resolve=>entry.addEventListener('toggle',resolve,{once:true}));entry.open=open;await changed;};
   await toggle(true);assert.equal(formats,4);assert.ok(entry.textContent.includes(new Date(oldTime).toLocaleString(lang)));assert.ok(!entry.textContent.includes(new Date(newTime).toLocaleString(lang)));assert.ok(entry.textContent.includes(catalog.analysisVerdict_none.message));
   const children=entry.children.length;await toggle(false);await toggle(true);assert.equal(entry.children.length,children);assert.equal(formats,4);
   entry.querySelector('summary').focus();c.a.render(data,labels);entry=root.querySelector('[data-key="hybridanalysis:report:message"]');assert.equal(entry.open,true);assert.equal(root.activeElement.dataset.focusKey,'hybridanalysis:report:message');assert.ok(entry.textContent.includes(new Date(newTime).toLocaleString(lang)));assert.ok(entry.textContent.includes(catalog.analysisVerdict_malicious.message));
  }finally{dom.window.close();}
 }
});

test('serialized current warning jump chooses the strongest active finding without inheriting historical warnings',()=>{
 const a=model();for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body data-thundy-analysis-view="expert"></body></html>',{pretendToBeVisual:true});
  try{
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(key=>catalog[key]?.message || 'MISSING:'+key);
   const data={local:{state:'checked'},rows:[{provider:'urlhaus',scope:'domain',resource:'link:0',state:'checked',source:'remote',verdict:'suspicious',observedAt:100},{provider:'virustotal',scope:'hash',resource:'attachment:1.2',state:'checked',source:'cache',verdict:'malicious',observedAt:200}],sourceHistory:{rows:[{provider:'urlscan',scope:'url',state:'checked',verdict:'malicious',observedAt:300}]}};
   const c=vm.createContext({document:dom.window.document,Date,labels,data});vm.runInContext('globalThis.render=('+a.render.toString()+');render(data,labels);',c);
   const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot,jump=root.querySelector('[data-focus-key="current-find-warning"]');
   assert.equal(jump.textContent,catalog.analysisCurrentFindWarning.message);jump.click();
   const target=root.querySelector('[data-key="virustotal:hash:attachment:1.2"]');assert.equal(target.open,true);assert.equal(root.activeElement,target.querySelector('summary'));assert.ok(target.querySelector('summary').getAttribute('aria-label').startsWith('VirusTotal · '));assert.equal(target.querySelector('.service-status').textContent,'VirusTotal');assert.ok(target.querySelector('small'));assert.equal(root.querySelector('[data-key="urlhaus:domain:link:0"]').open,false);
   c.render({...data,rows:[]},labels);assert.equal(root.querySelector('[data-focus-key="current-find-warning"]'),null);assert.ok(root.querySelector('[data-focus-key="history-find-warning"]'));assert.equal(root.querySelector('.card').style.borderColor,'');
  }finally{dom.window.close();}
 }
});

test('inventory provider index preserves resource ownership and deduplicates verdicts with provenance',()=>{
 const a=model(),dom=new JSDOM('<html lang="en"><body data-thundy-analysis-view="expert"></body></html>');try{
  const catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),labels=a.labels(key=>catalog[key]?.message),c=vm.createContext({document:dom.window.document,Date,URL});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
  const rows=[{provider:'urlhaus',scope:'domain',resource:'link:0'},{provider:'virustotal',scope:'hash',resource:'link:0'},{provider:'urlhaus',scope:'url',resource:'link:0'},{provider:'hybridanalysis',scope:'report',resource:'link:1'}].map(row=>({...row,state:'checked',source:'stored',verdict:'none'}));
  const original=JSON.stringify(rows),host=c.a.render({rows,local:{state:'checked'},resourceLabels:{'link:0':'first','link:1':'second','link:2':'third'}},labels),items=host.shadowRoot.querySelectorAll('[data-key="resources"] li');
  const expected=brand=>[brand,labels.providerNoDetection,labels.analysisSource_stored].join(' · ');
  assert.deepEqual([...items[0].querySelectorAll('div')].slice(1).map(node=>node.textContent),[expected('URLhaus'),expected('VirusTotal')]);
  assert.equal(items[1].lastChild.textContent,expected('Hybrid Analysis'));assert.equal(items[2].lastChild.textContent,catalog.analysisResourceNoExternal.message);assert.equal(JSON.stringify(rows),original);
 }finally{dom.window.close();}
});

test('message and popup distinguish a flagged attachment from clean links and compare findings only for the same target', async () => {
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 const labels=a.labels(key=>catalog[key]?.message);
 for(const surface of ['message','popup']){
  const dom=new JSDOM('<html lang="en"><body></body></html>');
  try{
   const requests=[];
   const c=vm.createContext({document:dom.window.document,Date,labels,browser:{runtime:{
    sendMessage:async request=>{requests.push(JSON.parse(JSON.stringify(request)));return {success:true,dialog:true};}
   }}});
   vm.runInContext('globalThis.render='+a.render.toString(),c);
   const row=(provider,scope,resource,verdict,signals=[])=>({provider,scope,resource,verdict,signals,state:'checked',source:'stored'});
   const data={messageId:7,inlineProviderIds:['hybridanalysis','urlscan'],attachmentActions:true,local:{state:'checked',score:5},rows:[
    row('hybridanalysis','report','attachment:1.2','malicious',[{code:'threat_score',value:93}]),
    row('urlscan','url','link:0','none')
   ],resourceLabels:{'attachment:1.2':'document.pdf','link:0':'https://example.invalid/doc?x=5#view'}};
   const root=c.render(data,labels,'',{surface}).shadowRoot;
   const inventory=()=>[...root.querySelectorAll('[data-key="overview-resources"] li')];
   assert.match(root.textContent,new RegExp(labels.analysisSimpleDanger));
   assert.ok(!root.textContent.includes(labels.analysisConflict));
   assert.match(inventory()[0].textContent,/Hybrid Analysis.*93 \/ 100/);
   assert.match(inventory()[1].textContent,/example\.invalid\/doc\?x=5#view.*urlscan/);
   inventory()[0].querySelector('button').click();
   await new Promise(setImmediate);
   assert.deepEqual(requests,[{action:'startAttachmentDownload',messageId:7,partName:'1.2'}]);
   c.render({...data,rows:[...data.rows,row('hybridanalysis','report','link:0','suspicious')]},labels,'',{surface});
   assert.match(inventory()[1].textContent,/Hybrid Analysis.*urlscan/);
   assert.ok(root.textContent.includes(labels.analysisConflict));
  }finally{dom.window.close();}
 }
});

test('overview states, bound cached VirusTotal finding and focus survive live updates in all six languages',()=>{
 const a=model();
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html lang="'+lang+'"><body></body></html>',{pretendToBeVisual:true});
  try{
   const document=dom.window.document,catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message);
   document.documentElement.dataset.thundyAnalysisMessage='7';
   const c=vm.createContext({document,Date});vm.runInContext('globalThis.render='+a.render.toString(),c);
   const data={messageId:7,inlineProviderIds:['virustotal'],attachmentActions:true,local:{state:'checked',score:0},rows:[],
    resourceLabels:{'attachment:1':'other.txt','attachment:2':'result.txt'}};
   const render=patch=>c.render({...data,...patch},labels,'',{surface:'message'});
   const root=render().shadowRoot;
   const title=()=>root.querySelector('.finding-card h2').textContent;
   assert.equal(title(),labels.analysisLocalNoFinding);
   assert.ok(!root.textContent.includes(labels.analysisContinueWarning));
   render({local:{state:'pending'}});assert.equal(title(),labels.analysisRunningHeading);
   assert.ok(root.querySelector('.local-score').textContent.includes(labels.auditUnavailable));
   render({local:{state:'incomplete'}});assert.equal(title(),labels.analysisSimpleIncomplete);
   const result={provider:'virustotal',source:'cache',scope:'hash',resource:'attachment:2',verdict:'suspicious',state:'checked'};
   const key='overview-resources:open:attachment:2';
   root.querySelector('[data-key="inline-inspection"]').open=true;
   root.querySelector('[data-key="overview-resources"]').open=true;
   root.querySelector('[data-focus-key="'+key+'"]').focus();
   const apply=style=>{style.textContent='.card { color-scheme:dark; }';};
   document.__thundyMessageAppearance=apply;
   const palette=root.querySelector('style[data-thundy-theme]');apply(palette);
   assert.equal(root.activeElement.dataset.focusKey,key);
   render({rows:[result]});
   assert.equal(title(),labels.analysisSimpleCaution);
   const first=root.querySelector('[data-key="overview-resources"] [data-resource]');
   assert.equal(first.dataset.resource,'attachment:2');
   assert.ok(first.textContent.includes(['VirusTotal',labels.providerSuspicious,labels.analysisSource_cache].join(' · ')));
   assert.equal(root.querySelector('style[data-thundy-theme]'),palette);
   assert.equal(root.activeElement.dataset.focusKey,key);
   document.documentElement.dataset.thundyAnalysisMessage='8';
   assert.equal(render({rows:[{...result,verdict:'malicious'}]}),null);
   assert.equal(title(),labels.analysisSimpleCaution);
  } finally { dom.window.close(); }
 }
});

test('inline cards hide inspection by default and retain the score and detection grouping disclosures',()=>{
 const a=model(),dom=new JSDOM('<body></body>',{pretendToBeVisual:true});
 try {
  const document=dom.window.document;
  document.documentElement.dataset.thundyAnalysisMessage='7';
  const c=vm.createContext({document,Date});vm.runInContext('globalThis.render='+a.render.toString(),c);
  const labels=a.labels(key=>key);
  const data={messageId:7,inlineProviderIds:['virustotal'],rows:[],local:{state:'checked',heuristicScore:100,localRawScore:140,localContributions:[{label:'SPF',points:50},{label:'Other rules',points:90}]},
   resourceLabels:{'attachment:1':'sample.bin'},resourceDetections:{'attachment:1':[{provider:'virustotal',detections:[
    {kind:'family',value:'Emotet'},{kind:'category',value:'trojan'}]}]}};
  const root=c.render(data,labels,'',{surface:'message'}).shadowRoot;
  const details=key=>root.querySelector('[data-key="'+key+'"]');
  assert.equal(details('inline-inspection').open,false);
  assert.equal(details('local-score-breakdown').open,false);
  assert.ok(details('local-score-breakdown').textContent.includes('min(140, 100) = 100'));
  details('local-score-breakdown').open=true;
  details('inline-inspection').open=true;
  details('overview-resources').open=true;
  const key='overview-resources:detection-groups';
  details(key).open=true;
  const selected=details(key).querySelector('select');
  assert.match(details(key).querySelector('li').textContent,/Emotet.*sample\.bin/);
  selected.value='category';selected.dispatchEvent(new dom.window.Event('change'));selected.focus();
  c.render(data,labels,'',{surface:'message'});
  assert.ok(details('local-score-breakdown').open && details('inline-inspection').open && details(key).open);
  assert.equal(root.activeElement.value,'category');
  assert.match(details(key).querySelector('li').textContent,/detectionCategory_trojan.*sample\.bin/);
 } finally {dom.window.close();}
});

test('expert view binds ATT&CK techniques to the reported resource and displays trusted authentication and subtotals',()=>{
    const a = model();
    const dom = new JSDOM('<body data-thundy-analysis-view="expert"></body>');
    try {
        const sent = [];
        const c = vm.createContext({document:dom.window.document,Date,browser:{runtime:{sendMessage:async request=>{sent.push(request);}}}});
        vm.runInContext('globalThis.render='+a.render.toString(),c);
        const mitre = (id,technique) => [{key:'attck_id',value:id},{key:'technique',value:technique}];
        const report = (...rows) => ({sections:[{id:'mitre',rows}]});
        const data = {rows:[],resourceLabels:{'attachment:1':'sample.bin'},local:{state:'checked',heuristicScore:90,
            localRawScore:90,localContributions:[{points:50,label:'First signal'},{points:40,label:'Second signal'}],
            authentication:{trusted:true,results:{spf:['fail'],dkim:['pass'],dmarc:['pass'],arc:['none']}}},
            hybridReports:{'attachment:1':report(mitre('T1566.001','Spearphishing Attachment'),mitre('T1566.001','duplicate'),
                mitre('T1566/?foreign=1','invalid')),
                'attachment:2':report(mitre('T1566.002','unbound'))}};
        const root = c.render(data,a.labels(key=>key),'').shadowRoot;
        const techniques = root.querySelector('[data-key="attack-techniques"]');
        assert.equal(techniques.querySelectorAll('li').length,1);
        assert.match(techniques.textContent,/sample\.bin.*T1566\.001.*Spearphishing Attachment/);
        techniques.querySelector('button').click();
        assert.equal(sent[0].technique,'T1566.001');
        const methods = [...root.querySelectorAll('[data-key="mail-authentication"] dd')].map(node=>node.textContent);
        assert.deepEqual(methods,['fail','pass','pass','none']);
        const subtotal = root.querySelector('[data-key="local-score-breakdown"] ol li:last-child');
        assert.match(subtotal.textContent,/Second signal.*50 \+ 40 = 90/);
    } finally { dom.window.close(); }
});

test('inline renders only configured services and keeps anonymous warnings as settings change', async () => {
 const a = model(), dom = new JSDOM('<html lang="de"><body></body></html>', {pretendToBeVisual:true});
 try {
  const catalog = JSON.parse(fs.readFileSync('_locales/de/messages.json'));
  const labels = a.labels(key => catalog[key]?.message);
  const calls = [];
  const c = vm.createContext({document:dom.window.document, Date, browser:{runtime:{
   sendMessage:async request => { calls.push(request.action); return {success:true}; }
  }}});
  vm.runInContext('globalThis.render='+a.render.toString(), c);
  const bound = {provider:'hybridanalysis',scope:'report',resource:'link:0',state:'checked',source:'stored',verdict:'malicious'};
  const data = {
   messageId:7, inlineProviderIds:['virustotal'], local:{state:'checked',score:0}, rows:[bound],
   resourceLabels:{'link:0':'https://fixture.invalid/'},
   resourceDetections:{'link:0':[{provider:'hybridanalysis',detections:[{kind:'family',value:'ExampleFamily'}]}]},
   hybridReports:{'link:0':{schemaVersion:1,sections:[{id:'mitre',rows:[]}]}},
   urlscanReports:{'link:0':'https://urlscan.io/result/fixture/'},
   sourceHistory:{rows:[{...bound,provider:'abuseipdb',scope:'ip',resource:null}]},
   providerAccess:{hybridanalysis:{configured:false},virustotal:{configured:true}},
   availability:{hybridanalysis:'unconfigured',virustotal:'permission',abuseipdb:'provider_disabled'},
   scanJob:{state:'blocked',migration:true,providers:{virustotal:{checks:[{reason:'permission'}]},abuseipdb:{checks:[{reason:'provider_disabled'}]}}}
  };
  const render = (inlineProviderIds, surface = 'message') => c.render({...data,inlineProviderIds},labels,'',{surface}).shadowRoot;
  const root = render(data.inlineProviderIds);
  assert.deepEqual([...root.querySelectorAll('.services [data-provider]')].map(node=>node.dataset.provider),['virustotal']);
  assert.match(root.querySelector('.scan-actions').textContent,/VirusTotal/);
  assert.ok(root.querySelector('[data-provider="virustotal"]').textContent.includes(labels.analysisReason_permission));
  assert.ok(root.querySelector('.finding-card > p.warning').textContent.includes(labels.analysisVerdict_malicious));
  assert.ok(root.querySelector('.finding-card').textContent.includes(labels.analysisHistoryFlagged));
  assert.doesNotMatch(root.textContent,/Hybrid Analysis|URLhaus|AbuseIPDB|urlscan\.io|ExampleFamily/);
  assert.equal(root.querySelector('button[data-focus-key*="report"]'),null);
  assert.ok(!root.textContent.includes(labels.analysisStoredDataIncomplete));
  root.querySelector('[data-key="inline-inspection"]').open = true;
  root.querySelector('[data-focus-key="view-switch"]').click();
  root.querySelector('[data-focus-key="scan-start"]').focus();
  render([]);
  assert.equal(root.querySelector('.scan-actions'),null);
  assert.equal(root.querySelector('.services'),null);
  assert.equal(root.querySelector('[data-key="provider-technical"]'),null);
  assert.match(root.querySelector('.local-score').textContent,/0 \/ 100/);
  const settings = root.querySelector('.finding-card > [data-focus-key="scan-settings"]');
  assert.equal(root.activeElement, settings);
  settings.click();
  assert.deepEqual(calls,['openScanSettings']);
  render(['hybridanalysis']);
  assert.ok(root.querySelector('[data-provider="hybridanalysis"] .service-results'));
  assert.ok(root.querySelector('[data-focus-key^="hybrid-report:"]'));
  assert.ok(root.querySelector('[data-focus-key="scan-start"]'));
  const activePopup = render(['virustotal'], 'popup');
  const popupScan = activePopup.querySelector('[data-focus-key="scan-start"]');
  assert.ok(popupScan);
  assert.ok(activePopup.querySelector('.scan-actions').textContent.includes(labels.scanMigrationNotice));
  popupScan.focus();
  const popup = render([], 'popup');
  assert.equal(popup.querySelector('.scan-actions'),null);
  assert.equal(popup.activeElement?.dataset.focusKey,'scan-settings');
  assert.ok(!popup.textContent.includes(labels.scanMigrationNotice));
  assert.match(popup.querySelector('.local-score').textContent,/0 \/ 100/);
  assert.match(popup.querySelector('[data-provider="hybridanalysis"]').textContent,/Hybrid Analysis/);
  assert.match(popup.querySelector('[data-key="unbound-history"]').textContent,/AbuseIPDB/);
  assert.equal(data.rows[0],bound);
  const fresh = c.render({messageId:7,inlineProviderIds:[],rows:[],local:{state:'checked',score:0},
   scanJob:{state:'running'}},labels,'',{surface:'message'}).shadowRoot;
  assert.equal(fresh.querySelector('.finding-card h2').textContent,labels.analysisLocalNoFinding);
  assert.equal(fresh.querySelector('.scan-actions'),null);
 } finally { dom.window.close(); }
});

test('archived attachment evidence stays visible beside the separate decision score in both views',()=>{
 const a=model();
 for(const lang of ['en','de','fr','es','it','pl']){
  const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json'));
  const labels=a.labels(key=>catalog[key]?.message);
  const warning=catalog.reasonArchivedSuspiciousAttachment.message
   .replace('$NAME$','<img src=fixture.png>').replace('$PROVIDER$','Hybrid Analysis').replace('$OBSERVED$','17:00');
  for(const surface of ['message','popup']){
   const dom=new JSDOM('<html lang="'+lang+'"><body></body></html>');
   try{
    const c=vm.createContext({document:dom.window.document,Date});
    vm.runInContext('globalThis.render='+a.render.toString(),c);
    const data={messageId:7,inlineProviderIds:['hybridanalysis'],inlineReasons:{reasons:['First','Second','Third',warning],archivedAttachmentReasons:[warning]},
     rows:[],local:{state:'checked',heuristicScore:0,score:30,riskModelVersion:2,
     reasons:['First','Second','Third',warning],archivedAttachmentReasons:[warning]}};
    const root=c.render(data,labels,'',{surface}).shadowRoot;
    const visible=()=>[...root.querySelectorAll('.card')].find(card=>!card.hidden);
    assert.equal(visible().querySelector('h2').textContent,catalog.analysisSimpleCaution.message);
    assert.match(visible().textContent,/30 \/ 100/);
    assert.equal(visible().querySelector('li.warning').textContent,warning);
    root.querySelector('[data-focus-key="view-switch"]').click();
    assert.equal(visible().querySelector('li.warning').textContent,warning);
    assert.equal(visible().querySelector('img'),null);
    assert.equal(visible().querySelector('.service-results'),null);
   } finally{dom.window.close();}
  }
 }
});

test('Hybrid Analysis API v2 Quick-Scan and Overview payloads classify id, finished, whitelisted and scanners_v2 accurately',()=>{
 const a=model();
 assert.deepEqual({...a.spec('https://hybrid-analysis.com/api/v2/quick-scan/64f123')},{provider:'hybridanalysis',scope:'report'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'file'},200,{id:'qs-123',sha256:'abc',finished:false})},{state:'submitted',verdict:'unknown'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{id:'qs-123',sha256:'abc',finished:false,scanners:[{name:'CrowdStrike Falcon',status:'in-progress'}]})},{state:'incomplete',verdict:'unknown'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'hash'},200,{sha256:'abc',verdict:'whitelisted',whitelisted:true})},{state:'checked',verdict:'none'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{sha256:'abc',verdict:null,whitelisted:false,scanners_v2:{metadefender:{status:'malicious',positives:4,total:35}}})},{state:'checked',verdict:'malicious'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{sha256:'abc',verdict:'no-classification',scanners:[{name:'MetaDefender',status:'clean',positives:0,total:35}]})},{state:'checked',verdict:'none'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{threat_level:0})},{state:'checked',verdict:'none'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{threat_level:1})},{state:'checked',verdict:'suspicious'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{threat_level:2})},{state:'checked',verdict:'malicious'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{threat_score:15})},{state:'checked',verdict:'none'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,[{threat_level:0,threat_score:5}])},{state:'checked',verdict:'none'});
 assert.deepEqual({...a.response({provider:'hybridanalysis',scope:'report'},200,{scanners:[{name:'MetaDefender',status:'harmless'}]})},{state:'checked',verdict:'none'});
});

test('VirusTotal, URLhaus, AbuseIPDB and URLScan.io API response parsers handle normalized and edge payloads accurately',()=>{
 const a=model();
 // VirusTotal unwrapped last_analysis_stats and suspicious
 assert.deepEqual({...a.response({provider:'virustotal',scope:'hash'},200,{last_analysis_stats:{malicious:0,suspicious:2,harmless:60,undetected:8}})},{state:'checked',verdict:'suspicious'});
 assert.deepEqual({...a.response({provider:'virustotal',scope:'ip'},200,{attributes:{last_analysis_stats:{malicious:3,suspicious:0,harmless:60}}})},{state:'checked',verdict:'malicious'});
 // URLhaus string url_count, urls array, and URL endpoint fields
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},200,{query_status:'ok',url_count:'3'})},{state:'checked',verdict:'malicious'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},200,{query_status:'ok',urls:[{url:'https://bad.example/payload.exe'}]})},{state:'checked',verdict:'malicious'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'url'},200,{query_status:'ok',url_status:'online',threat:'malware_download'})},{state:'checked',verdict:'malicious'});
 // AbuseIPDB suspicious range (25..50) and whitelisted override
 assert.deepEqual({...a.response({provider:'abuseipdb',scope:'ip'},200,{data:{abuseConfidenceScore:35,isWhitelisted:false}})},{state:'checked',verdict:'suspicious'});
 assert.deepEqual({...a.response({provider:'abuseipdb',scope:'ip'},200,{data:{abuseConfidenceScore:85,isWhitelisted:true}})},{state:'checked',verdict:'none'});
 // URLScan.io engines maliciousTotal, brand objects, and suspicious score
 assert.deepEqual({...a.response({provider:'urlscan',scope:'report'},200,{verdicts:{overall:{malicious:false,score:10},engines:{maliciousTotal:2}}})},{state:'checked',verdict:'malicious'});
 assert.deepEqual({...a.response({provider:'urlscan',scope:'report'},200,{verdicts:{overall:{malicious:false,score:65},urlscan:{brands:[{name:'PayPal',key:'paypal'}]}}})},{state:'checked',verdict:'suspicious'});
 assert.deepEqual({...a.response({provider:'urlscan',scope:'report'},200,{page:{url:'https://clean.example'}})},{state:'received',verdict:'unknown'});
 // Legacy restoration of stored urlscan link verdict
 const legacyUrlscan=a.legacy({links:[{url:'https://phish.example',state:'UNKNOWN',urlscan:{status:'MALICIOUS_VISUAL',observedAt:500}}]});
 assert.equal(legacyUrlscan.rows.length,1);
 assert.equal(legacyUrlscan.rows[0].provider,'urlscan');
 assert.equal(legacyUrlscan.rows[0].verdict,'malicious');
 assert.equal(legacyUrlscan.rows[0].observedAt,500);

 // Status code and error harmonization (404, 429, 401)
 assert.deepEqual({...a.response({provider:'virustotal',scope:'hash'},404,{})},{state:'not_found',verdict:'unknown',errorDetails:'Element not yet recorded in VirusTotal database.'});
 assert.deepEqual({...a.response({provider:'virustotal',scope:'hash'},429,{})},{state:'failed',verdict:'unknown',errorCode:'rate_limited',errorDetails:'The VirusTotal rate limit or quota was reached. Please try again later.'});
 assert.deepEqual({...a.response({provider:'virustotal',scope:'hash'},429,{retry_after:42})},{state:'failed',verdict:'unknown',errorCode:'rate_limited',errorDetails:'Rate limit or quota reached. Please try again in 42 seconds.',retryAfter:42});
 assert.deepEqual({...a.response({provider:'virustotal',scope:'hash'},401,{})},{state:'failed',verdict:'unknown',errorCode:'invalid_key',errorDetails:'Invalid or unauthorized VirusTotal API key.'});
 assert.deepEqual({...a.response({provider:'abuseipdb',scope:'ip'},429,{})},{state:'failed',verdict:'unknown',errorCode:'rate_limited',errorDetails:'The AbuseIPDB rate limit or quota was reached. Please try again later.'});
 assert.deepEqual({...a.response({provider:'abuseipdb',scope:'ip'},401,{})},{state:'failed',verdict:'unknown',errorCode:'invalid_key',errorDetails:'Invalid or unauthorized AbuseIPDB API key.'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},429,{})},{state:'failed',verdict:'unknown',errorCode:'rate_limited',errorDetails:'The URLhaus rate limit or quota was reached. Please try again later.'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},401,{})},{state:'failed',verdict:'unknown',errorCode:'invalid_key',errorDetails:'Invalid or unauthorized URLhaus API key.'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},200,{query_status:'invalid_api_key'})},{state:'failed',verdict:'unknown',errorCode:'invalid_key',errorDetails:'Invalid or unauthorized URLhaus API key.'});
 assert.deepEqual({...a.response({provider:'urlhaus',scope:'domain'},200,{query_status:'host_not_found'})},{state:'not_found',verdict:'unknown'});
});



test('scan actions stay visible in both views, use accepted state and disable running duplicate starts',async()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),labels=a.labels(k=>catalog[k]?.message);
 const dom=new JSDOM('<html lang="en"><body></body></html>');const calls=[];
 try {
 const data={messageId:7,contextToken:'document',local:{state:'checked'},rows:[],scanJob:{state:'pending',manualAllowed:true,completed:1,total:2}};
 const c=vm.createContext({document:dom.window.document,URL,Date,data,labels,browser:{runtime:{sendMessage:async request=>{calls.push(request);return request.action==='getMessageAnalysis'?{success:true,messageId:7,contextToken:'document'}:{success:true,id:'new-job',state:'queued'};}}}});
 vm.runInContext(source,c);vm.runInContext('ThundyAnalysis.render(data,labels);',c);
 let root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
 const button=root.querySelector('[data-focus-key="scan-start"]');assert.equal(button.textContent,catalog.scanRefresh.message);assert.equal(root.querySelector('.scan-actions').hidden,false);
 const progress=dom.window.document.getElementById('thundy-scan-progress').shadowRoot;
 button.click();await new Promise(setImmediate);assert.equal(calls[0].action,'getMessageAnalysis');assert.equal(calls[1].operation,'refresh');assert.equal(calls[1].contextToken,'document');assert.equal(progress.querySelector('.scan-state').textContent,catalog.scanState_queued.message);assert.equal(button.disabled,true);
 root.querySelector('[data-focus-key="view-switch"]').click();assert.equal(root.querySelector('.scan-actions').hidden,false);
 data.scanJob.state='running';vm.runInContext('ThundyAnalysis.render(data,labels);',c);root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.equal(root.querySelector('[data-focus-key="scan-start"]').disabled,true);
 assert.equal(progress.querySelector('.scan-state').textContent,catalog.scanState_running.message);
 } finally {dom.window.close();}
});

for (const inline of [false,true]) test('top progress follows the scan without replacing the message finding; inline='+inline,async()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 const dom=new JSDOM('<html data-thundy-analysis-message="7"><body><main><header>Popup</header><div id="analysisSourceMount"></div></main></body></html>');
 try {
  const document=dom.window.document;
  const labels=a.labels(key=>catalog[key]?.message);
  const context=vm.createContext({document,URL,Date});
  const render=vm.runInContext('('+a.render.toString()+')',context);
  const data={messageId:7,inlineProviderIds:['urlscan'],local:{state:'checked',score:0},rows:[]};
  const surface=inline?{surface:'message',bound:true}:{};
  const parent=inline?document.body:document.querySelector('main');
  const summary=render({...data,scanJob:{state:'queued',total:0,completed:0}},labels,'',surface).shadowRoot;
  const host=parent.firstElementChild, progress=host.shadowRoot;
  assert.equal(host.id,'thundy-scan-progress');
  if(inline) assert.equal(summary.querySelector('.inline-inspection').open,false);
  const bar=progress.querySelector('[role=progressbar]'), status=progress.querySelector('[role=status]');
  const badge=progress.querySelector('.finding-badge');
  assert.equal(bar.hidden,false);assert.equal(bar.hasAttribute('aria-valuenow'),false);
  assert.equal(badge.dataset.finding,'unknown');

  const flagged={provider:'urlscan',resource:'link:0',scope:'url',state:'checked',responses:1,verdict:'malicious'};
  render({...data,rows:[flagged],scanJob:{state:'running',total:8,completed:3}},labels,'',surface);
  assert.equal(parent.firstElementChild,host);
  assert.equal(bar.getAttribute('aria-valuenow'),'3');assert.equal(bar.getAttribute('aria-valuemax'),'8');
  assert.equal(bar.style.getPropertyValue('--scan-completed'),'37.5%');
  assert.equal(badge.dataset.finding,'malicious');
  assert.equal(summary.querySelector('.scan-actions').textContent.includes(catalog.scanProgress.message),false);

  render({...data,rows:[{...flagged,state:'submitted',completion:'pending'}],scanJob:{state:'completed',total:8,completed:8}},labels,'',surface);
  assert.equal(bar.getAttribute('aria-valuenow'),'8');
  assert.equal(status.textContent,catalog.scanState_pending.message);
  assert.equal(progress.querySelector('.thundy-surface').dataset.tone,'warning');
  assert.equal(badge.dataset.finding,'malicious');

  render({...data,scanJob:{state:'failed',total:8,completed:2}},labels,'',surface);
  assert.equal(status.textContent,catalog.scanState_failed.message);
  assert.equal(progress.querySelector('.thundy-surface').dataset.tone,'error');
  assert.equal(badge.dataset.finding,'unknown');

  render({...data,scanJob:{state:'completed',total:8,completed:8}},labels,'',surface);
  assert.equal(status.textContent,catalog.scanState_completed.message);
  assert.equal(badge.dataset.finding,'none');
  render({...data,inlineProviderIds:[],scanJob:inline?{state:'running',total:8,completed:3}:null},labels,'',surface);
  assert.equal(status.textContent,catalog.analysisLocalChecked.message);assert.equal(bar.hidden,true);
  assert.equal(bar.hasAttribute('aria-valuenow'),false);

  if(inline) {
   context.browser={scripting:{executeScript:async ({func,args})=>func(...args)}};
   const bind=vm.runInContext(fs.readFileSync('message_ui.js','utf8')+'\nbindDisplayedAnalysisMessage;',context);
   await bind(1,8);
   assert.equal(host.isConnected,false);
  } else document.documentElement.dataset.thundyAnalysisMessage='8';
  assert.equal(render(data,labels,'',surface),null);
  render({...data,messageId:8,local:{state:'checked',score:50}},labels,'',surface);
  assert.equal(parent.firstElementChild.shadowRoot.querySelector('.finding-badge').dataset.finding,'suspicious');
 } finally {dom.window.close();}
});

test('Hybrid report details render in popup and serialized email in all six languages without network or markup execution',async()=>{
 const a=model();
 const c0=vm.createContext({URL});vm.runInContext(fs.readFileSync('provider_results.js','utf8')+'\nglobalThis.p=ThundyProviderResults;',c0);
 const report=c0.p.hybridDetails({sha256:'ab'.repeat(32),finished:false,verdict:'malicious',scanners_v2:{Fixture:{status:'malicious',positives:1,total:20}},signatures:[{name:'<img src=x onerror=alert(1)>',threat_level:2}],mitre_attcks:[{attck_id:'T1059'}]});
 for(const lang of ['en','de','fr','es','it','pl'])for(const serialized of [false,true]){
  const dom=new JSDOM('<html><body></body></html>');
  try{
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message||'MISSING:'+k);
   const data={messageId:7,local:{state:'checked'},rows:[],hybridReports:{'link:0':{...report,observedAt:100},'invalid-reference':report},resourceLabels:{'link:0':'example.invalid'}};
   const c=vm.createContext({document:dom.window.document,Date,labels,data,fetch:()=>{throw Error('No network permitted');}});if(!serialized)vm.runInContext(source,c);
   const render=()=>vm.runInContext(serialized?'('+a.render.toString()+')(data,labels)':'ThundyAnalysis.render(data,labels)',c);
   render();const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
   const panel=root.querySelector('.hybrid-expert');assert.equal(root.querySelectorAll('.hybrid-expert').length,1);assert.equal(panel.closest('.card').hidden,true);
   root.querySelector('[data-focus-key="view-switch"]').click();assert.equal(panel.closest('.card').hidden,false);panel.open=true;
   for(const group of panel.querySelectorAll('details')){group.open=true;group.dispatchEvent(new dom.window.Event('toggle'));}
   assert.ok(panel.textContent.includes('T1059'));assert.ok(panel.textContent.includes('Fixture'));assert.ok(panel.textContent.includes('<img src=x onerror=alert(1)>'));assert.equal(panel.querySelectorAll('img,script,a').length,0);assert.ok(panel.textContent.includes(catalog.hybridExpertMissing.message));assert.ok(!panel.textContent.includes('MISSING:'));
   render();assert.equal(root.querySelector('[data-key="hybrid:link:0:mitre"]').open,true);assert.ok(root.querySelector('.hybrid-expert').textContent.includes('T1059'));
   data.hybridReports={};render();assert.equal(root.querySelector('.hybrid-expert'),null);
  }finally{dom.window.close();}
 }
});

test('saved display defaults apply to both renderers without overriding manual switching or protection',()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 for(const serialized of [false,true]){
  const dom=new JSDOM('<html><body></body></html>');try{
   const data={local:{state:'checked'},rows:[{provider:'hybridanalysis',scope:'report',resource:'link:0',state:'checked',verdict:'malicious',source:'remote'}],protection:{required:true,reason:'malicious',revision:1},displayPreferences:{view:'expert',hybridDetails:true},hybridReports:{'link:0':{schemaVersion:1,sections:[],emptySections:[]}}};
   const c=vm.createContext({document:dom.window.document,Date,data,labels:a.labels(k=>catalog[k]?.message)});if(!serialized)vm.runInContext(source,c);
   const render=()=>vm.runInContext(serialized?'('+a.render.toString()+')(data,labels)':'ThundyAnalysis.render(data,labels)',c);
   render();const host=dom.window.document.getElementById('thundy-analysis-status'),root=host.shadowRoot;
   assert.equal(host.dataset.view,'expert');assert.equal(root.querySelectorAll('.hybrid-expert').length,1);
   root.querySelector('[data-focus-key=view-switch]').click();render();assert.equal(host.dataset.view,'simple');
   data.displayPreferences={view:'expert',hybridDetails:false};render();assert.equal(host.dataset.view,'simple');assert.equal(root.querySelector('.hybrid-expert'),null);assert.ok(root.textContent.includes(catalog.analysisApprovalRequired.message));
   data.displayPreferences.view='simple';render();data.displayPreferences.view='expert';render();assert.equal(host.dataset.view,'expert');assert.equal(data.protection.required,true);
  }finally{dom.window.close();}
 }
});

test('manual view selection survives the first delayed settings response in popup and email',()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json'));
 for(const serialized of [false,true])for(const selected of ['simple','expert']){
  const dom=new JSDOM('<html><body></body></html>');try{
   const data={local:{state:'unrecorded'},rows:[],messageId:7};
   const c=vm.createContext({document:dom.window.document,Date,data,labels:a.labels(k=>catalog[k]?.message)});if(!serialized)vm.runInContext(source,c);
   const render=()=>vm.runInContext(serialized?'('+a.render.toString()+')(data,labels)':'ThundyAnalysis.render(data,labels)',c);
   render();const host=dom.window.document.getElementById('thundy-analysis-status'),root=host.shadowRoot;
   root.querySelector('[data-focus-key=view-switch]').click();if(selected==='simple')root.querySelector('[data-focus-key=view-switch]').click();
   assert.equal(host.dataset.view,selected);
   const configured=selected==='expert'?'simple':'expert';data.displayPreferences={view:configured,hybridDetails:true};render();
   assert.equal(host.dataset.view,selected,'delayed defaults must not undo an explicit choice');assert.equal(host.dataset.viewPreference,configured);
   data.displayPreferences.view=selected;render();data.displayPreferences.view=configured;render();assert.equal(host.dataset.view,configured,'a subsequent settings change still applies');
  }finally{dom.window.close();}
 }
});

test('quota metadata preserves zero and local provenance across restart and both six-language views',()=>{
 const a=model();for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<html><body data-thundy-analysis-view="expert"></body></html>');try{
   const c=vm.createContext({document:dom.window.document,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const m=c.a.create(),base={provider:'urlscan',scope:'url',resource:'link:0'};
   m.event({...base,phase:'start'});m.event({...base,phase:'finish',responded:false,state:'failed',verdict:'unknown',errorCode:'rate_limited',errorDetails:'Quota exhausted',localBackoff:true,quotaAction:'submit-unlisted',quotaRemaining:0,quotaLimit:10,quotaWindow:'day',quotaScope:'user',quotaResetAt:Date.now()+7200000,retryAt:Date.now()+7200000,retryAfter:7200});
   const row=m.data.rows[0];assert.equal(row.source,'attempt');assert.equal(row.responses,0);assert.equal(row.quotaRemaining,0);
   const restored=c.a.create(JSON.parse(JSON.stringify(m.data))).data;assert.equal(restored.rows[0].localBackoff,true);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(k=>catalog[k]?.message);
   const host=c.a.render(restored,labels);assert.ok(host.shadowRoot.textContent.includes(catalog.analysisLocalBackoff.message));assert.ok(host.shadowRoot.textContent.includes('quotaRemaining: 0'));
   m.event({...base,phase:'finish',responded:true,state:'checked',verdict:'none',observedAt:Date.now()});assert.equal(row.localBackoff,undefined);assert.equal(row.quotaRemaining,undefined);assert.equal(row.retryAt,undefined);assert.equal(row.retryAfter,undefined);assert.equal(row.errorCode,undefined);assert.equal(row.errorDetails,undefined);assert.equal(row.failures,1);
  }finally{dom.window.close();}
 }
});

test('deferred capacity is translated and never presented as a complete safe analysis',()=>{
 for(const lang of ['en','de','fr','es','it','pl']) {
  const dom=new JSDOM('<html><body></body></html>');
  try {
   const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
   const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json'));
   const data={local:{state:'checked',score:0},rows:[],scanJob:{state:'deferred',assessmentIncomplete:true,manualAllowed:true}};
   const host=c.a.render(data,c.a.labels(key=>catalog[key]?.message));
   const progress=dom.window.document.getElementById('thundy-scan-progress').shadowRoot;
   assert.equal(progress.querySelector('.scan-state').textContent,catalog.scanState_deferred.message);
   assert.ok(host.shadowRoot.textContent.includes(catalog.analysisSimpleIncomplete.message));
  } finally {dom.window.close();}
 }
});

for(const serialized of [false,true])test('manual scan renews an expired display snapshot before requesting provider work; serialized='+serialized,async()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),labels=a.labels(k=>catalog[k]?.message);
 const dom=new JSDOM('<html><body></body></html>'),calls=[];let admitted=0;
 try {
  const data={messageId:7,contextToken:'expired-context',local:{state:'checked'},rows:[],scanJob:{state:'blocked',manualAllowed:true}};
  const browser={runtime:{sendMessage:async request=>{
   calls.push(request);
   if(request.action==='getMessageAnalysis')return {success:true,messageId:7,contextToken:'current-context'};
   if(request.action==='requestScan'&&request.contextToken==='current-context'){admitted++;return {success:true,state:'queued'};}
   return {success:false,code:'MESSAGE_CONTEXT_CHANGED'};
  }}};
  const c=vm.createContext({document:dom.window.document,URL,Date,data,labels,browser});
  vm.runInContext(serialized?'('+a.render.toString()+')(data,labels);':source+'\nThundyAnalysis.render(data,labels);',c);
  const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
  root.querySelector('[data-focus-key="scan-start"]').click();await new Promise(setImmediate);
  assert.equal(admitted,1,'the visible Check now action must survive display-cache expiry');
  assert.equal(calls[0].action,'getMessageAnalysis');assert.equal(calls[1].contextToken,'current-context');
  assert.equal(dom.window.document.getElementById('thundy-scan-progress').shadowRoot.querySelector('.scan-state').textContent,catalog.scanState_queued.message);
 } finally {dom.window.close();}
});

for(const fresh of [null,{success:false},{success:true,messageId:8,contextToken:'other'},{success:true,messageId:7,contextToken:''}])test('manual scan refuses an unavailable or mismatched refreshed context: '+JSON.stringify(fresh),async()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/en/messages.json')),dom=new JSDOM('<html><body></body></html>'),calls=[];
 try {
  const c=vm.createContext({document:dom.window.document,URL,Date,data:{messageId:7,contextToken:'old',rows:[],scanJob:{state:'idle',manualAllowed:true}},labels:a.labels(k=>catalog[k]?.message),browser:{runtime:{sendMessage:async request=>{calls.push(request);return fresh;}}}});
  vm.runInContext('('+a.render.toString()+')(data,labels);',c);
  const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot,button=root.querySelector('[data-focus-key="scan-start"]');
  button.click();await new Promise(setImmediate);
  assert.equal(calls.length,1);assert.equal(calls[0].action,'getMessageAnalysis');assert.equal(button.disabled,false);
  const feedback = fresh?.success && fresh.contextToken ? 'analysisContextChanged' : 'scanContextUnavailable';
  assert.ok(root.querySelector('.scan-actions').textContent.includes(catalog[feedback].message));
  assert.equal(dom.window.document.getElementById('thundy-scan-progress').shadowRoot.querySelector('.scan-state').textContent,catalog.scanState_failed.message);
 } finally {dom.window.close();}
});

for(const lang of ['en','de','fr','es','it','pl'])test('scan omissions and archive refusal remain visible in both views: '+lang,()=>{
 const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),dom=new JSDOM('<html><body></body></html>');
 try{
  const data={messageId:7,local:{state:'checked'},rows:[],scanJob:{state:'completed',total:1,completed:1,reason:'source_capacity',manualAllowed:true,coverage:{incomplete:true,attachments:{total:2,prepared:1,readFailed:1},urls:{total:101,selected:100,omitted:1}}}};
  const c=vm.createContext({document:dom.window.document,URL,Date,data,labels:a.labels(k=>catalog[k]?.message),browser:{runtime:{sendMessage:async()=>({})}}});
  vm.runInContext('('+a.render.toString()+')(data,labels);',c);
  const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
  assert.equal(dom.window.document.getElementById('thundy-scan-progress').shadowRoot.querySelector('.scan-state').textContent,catalog.scanState_incomplete.message);
  assert.ok(root.textContent.includes(catalog.scanCoverage_read_failed.message));assert.ok(root.textContent.includes(catalog.scanCoverage_resource_limit.message));
  assert.ok(root.textContent.includes(catalog.scanFailure_source_capacity.message));assert.ok(root.textContent.includes('1 / 2'));assert.ok(root.textContent.includes('100 / 101'));
  assert.equal([...root.querySelectorAll('h2')].some(el=>!el.closest('[hidden]')&&el.textContent===catalog.analysisSimpleNone.message),false);
  root.querySelector('[data-focus-key="view-switch"]').click();assert.ok(root.textContent.includes(catalog.scanCoverage_read_failed.message));
 }finally{dom.window.close();}
});


test('stored reconciliation advances pending reports once and preserves live attempts and older findings',()=>{
 const a=model(),record=(report,time)=>({links:[{url:'https://example.com/',state:'KNOWN',report,report_fetched_at:time}]});
 const pending=record({id:'synthetic',finished:false},'2026-11-10T10:00:00Z'),finished=record({finished:true,verdict:'malicious',threat_score:85},'2026-11-10T10:01:00Z');
 const m=a.create(a.legacy(pending)),before=JSON.stringify(pending),counts=JSON.stringify([m.data.rows[0].responses,m.data.rows[0].cacheHits,m.data.rows[0].failures]);
 a.refreshStored(m,finished);assert.equal(m.data.rows[0].completion,'complete');assert.equal(m.data.rows[0].verdict,'malicious');
 assert.equal(JSON.stringify([m.data.rows[0].responses,m.data.rows[0].cacheHits,m.data.rows[0].failures]),counts);
 const stable=JSON.stringify(m.data);a.refreshStored(m,finished);assert.equal(JSON.stringify(m.data),stable);assert.equal(JSON.stringify(pending),before);
 a.refreshStored(m,record({finished:true,verdict:'clean'},'2026-11-10T09:00:00Z'));assert.equal(JSON.stringify(m.data),stable);
 for(const values of [{source:'remote'},{active:1,state:'running'},{source:'remote',state:'failed',failures:1,completion:'failed',errorCode:'rate_limited'}]){
  const live=a.create(a.legacy(pending));Object.assign(live.data.rows[0],values);const original=JSON.stringify(live.data);a.refreshStored(live,finished);assert.equal(JSON.stringify(live.data),original);
 }
});

test('source persistence diagnostics use translated fixed reasons without exposing raw failures',()=>{
 const a=model();for(const lang of ['en','de','fr','es','it','pl']){
  const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message);
  for(const reason of ['snapshot_count','snapshot_bytes','snapshot_collision','snapshot_invalid','storage_failed','CANARY_SECRET']){
   const dom=new JSDOM('<body></body>'),c=vm.createContext({document:dom.window.document,URL,Date,data:{local:{state:'checked'},rows:[],sourcePersistenceFailed:true,sourcePersistenceReason:reason},labels});
   vm.runInContext('('+a.render.toString()+')(data,labels)',c);
   const text=dom.window.document.getElementById('thundy-analysis-status').shadowRoot.textContent;
   assert.ok(text.includes(catalog.analysisPersistenceFailed.message));assert.ok(!text.includes('CANARY_SECRET'));
   if(reason!=='CANARY_SECRET')assert.ok(text.includes(catalog['analysisPersistence_'+reason].message));dom.window.close();
  }
 }
});


test('failed source persistence does not claim a fully documented external status or change an actual verdict',()=>{
 const a=model();for(const lang of ['en','de','fr','es','it','pl'])for(const rows of [[],[{provider:'hybridanalysis',scope:'report',resource:'link:0',source:'stored',state:'checked',verdict:'malicious',completion:'complete',responses:1,active:0}]]){
  const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=a.labels(k=>catalog[k]?.message),dom=new JSDOM('<body></body>');
  const c=vm.createContext({document:dom.window.document,URL,Date,data:{local:{state:'checked'},rows,sourcePersistenceFailed:true,sourcePersistenceReason:'snapshot_count'},labels});
  vm.runInContext('('+a.render.toString()+')(data,labels)',c);const root=dom.window.document.getElementById('thundy-analysis-status').shadowRoot;
  if(!rows.length){assert.equal(root.querySelector('.mode').textContent,catalog.analysisModeUnknown.message);assert.ok(root.textContent.includes(catalog.analysisSimpleDocumentationIncomplete.message));}
  else assert.ok(root.textContent.includes(catalog.analysisSimpleDanger.message));
  assert.equal(rows[0]?.completion,rows.length?'complete':undefined);dom.window.close();
 }
});


test('a documented URL verdict does not disappear or complete a separate unfinished Hybrid report',()=>{
 const a=model();for(const [status,verdict] of [['MALICIOUS','malicious'],['SUSPICIOUS','suspicious'],['CLEAN','none'],['UNKNOWN',null]]){
  const record={links:[{url:'https://example.com/',state:'UPLOADED',report:{id:'synthetic',finished:false},hybrid_verdict:{status,observedAt:12345}}]},before=JSON.stringify(record),rows=a.legacy(record).rows;
  assert.ok(rows.some(row=>row.scope==='report'&&row.completion==='pending'));
  if(verdict)assert.ok(rows.some(row=>row.scope==='url'&&row.state==='checked'&&row.verdict===verdict&&row.observedAt===12345));else assert.ok(!rows.some(row=>row.scope==='url'));
  assert.equal(JSON.stringify(record),before);
 }
});

test('newer stored reports recover failed source rows without rewriting earlier attempts',()=>{
 const a=model(),url='https://fixture.invalid/';
 for(const verdict of ['malicious','clean']){
  const original={links:[{url,state:'UPLOADED',report:{state:'ERROR'},report_fetched_at:new Date(100).toISOString()}]},before=JSON.stringify(original);
  const m=a.create(a.legacy(original)),row=m.data.rows[0];row.errorCode='earlier_error';row.errorDetails='Earlier stored attempt failed';
  const counters={responses:row.responses,failures:row.failures,cacheHits:row.cacheHits};
  const current={links:[{url,state:'KNOWN',report:{finished:true,verdict},report_fetched_at:new Date(200).toISOString()}]};
  a.refreshStored(m,current);assert.equal(row.verdict,verdict==='clean'?'none':'malicious');assert.equal(row.state,'checked');assert.equal(row.completion,'complete');assert.equal(row.observedAt,200);
  for(const [key,value] of Object.entries(counters))assert.equal(row[key],value);
  assert.equal(row.errorCode,'earlier_error');assert.equal(row.errorDetails,'Earlier stored attempt failed');assert.equal(JSON.stringify(original),before);
  for(const lang of ['en','de','fr','es','it','pl'])for(const view of ['simple','expert']){
   const dom=new JSDOM('<html><body data-thundy-analysis-view="'+view+'"></body></html>');
   try{const c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
    const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json'));m.data.local={state:'checked',score:0};c.a.render(m.data,c.a.labels(key=>catalog[key]?.message));
    const badge=dom.window.document.getElementById('thundy-analysis-status').shadowRoot.querySelector('[data-provider=hybridanalysis] .service-results');
    assert.equal(badge.textContent,catalog['analysisVerdict_'+row.verdict].message);
   }finally{dom.window.close();}
  }

  const stable=JSON.stringify(m.data);a.refreshStored(m,current);assert.equal(JSON.stringify(m.data),stable);
  for(const source of ['remote','attempt']){const live=a.create(a.legacy(original));live.data.rows[0].source=source;const unchanged=JSON.stringify(live.data);a.refreshStored(live,current);assert.equal(JSON.stringify(live.data),unchanged);}
  const active=a.create(a.legacy(original));active.data.rows[0].active=1;const unchanged=JSON.stringify(active.data);a.refreshStored(active,current);assert.equal(JSON.stringify(active.data),unchanged);
 }
});

test('message score is visible in both views across six languages, with unavailable separate from zero',()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const dom=new JSDOM('<body></body>'),c=vm.createContext({document:dom.window.document,URL,Date});vm.runInContext(source+';globalThis.a=ThundyAnalysis;',c);
  const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json')),labels=c.a.labels(k=>catalog[k]?.message);
  try{for(const score of [0,40,100]){
   const data={local:{state:'checked',score,reasons:score?['Local warning']:[]},rows:[]};const host=c.a.render(data,labels),root=host.shadowRoot;
   for(let i=0;i<2;i++){const visible=[...root.querySelectorAll('.local-score')].filter(n=>!n.closest('[hidden]'));assert.equal(visible.length,1);assert.ok(visible[0].textContent.includes(score+' / 100'));root.querySelector('[data-focus-key=view-switch]').click();}
   data.local={state:'failed',score:null};c.a.render(data,labels);assert.ok([...root.querySelectorAll('.local-score')].every(n=>!n.textContent.includes('0 / 100')));
  }}finally{dom.window.close();}
 }
});

for (const language of ['de','en']) test('link failures show their own cause and HTTP status in both resource views ('+language+')', () => {
    const a = model();
    const catalog = JSON.parse(fs.readFileSync('_locales/'+language+'/messages.json'));
    for (const inline of [false,true]) {
        const dom = new JSDOM('<html><body></body></html>');
        try {
            const data = {messageId:7, inlineProviderIds:['hybridanalysis','urlscan'], singleLinkChecks:true,
                resourceLabels:{'link:0':'https://one.invalid/','link:1':'https://two.invalid/','link:2':'https://three.invalid/'},
                rows:[
                    {resource:'link:0',provider:'hybridanalysis',scope:'url',state:'failed',source:'attempt',
                        verdict:'unknown',errorCode:'server_error',httpStatus:503},
                    {resource:'link:1',provider:'urlscan',scope:'url',state:'failed',source:'attempt',
                        verdict:'unknown',errorCode:'domain_unresolvable',httpStatus:400},
                    {resource:'link:2',provider:'urlscan',scope:'url',state:'failed',source:'attempt',verdict:'unknown'}
                ]};
            const c = vm.createContext({document:dom.window.document,URL,Date,data,inline,
                labels:a.labels(key=>catalog[key]?.message)});
            const host = vm.runInContext('('+a.render.toString()+')(data,labels,"",{surface:inline?"message":"popup"})',c);
            const inventory = host.shadowRoot.querySelector('[data-key="overview-resources"]');
            const resource = ref => inventory.querySelector('li[data-resource="'+ref+'"]').textContent;
            assert.ok(resource('link:0').includes(catalog.analysisErrorProvider.message+' (HTTP 503)'));
            assert.ok(resource('link:1').includes(catalog.urlscanDnsError.message+' (HTTP 400)'));
            assert.ok(resource('link:2').includes(catalog.analysisErrorNoDetail.message));
            assert.ok(!resource('link:0').includes(catalog.urlscanDnsError.message));
        } finally { dom.window.close(); }
    }
});


for (const surface of ['popup','message']) test('blocked checks explain their cause and route to the relevant control in '+surface, async () => {
    const a = model();
    const catalog = JSON.parse(fs.readFileSync('_locales/de/messages.json','utf8'));
    const labels = a.labels(key=>catalog[key]?.message);
    const dom = new JSDOM('<html lang="de"><body></body></html>');
    const calls = [];
    try {
        const browser = {runtime:{async sendMessage(request) { calls.push(request); return {success:true}; }}};
        const c = vm.createContext({document:dom.window.document,browser,URL,Date,labels,surface});
        vm.runInContext('globalThis.render='+a.render.toString(),c);
        const render = scanJob => c.render({messageId:7, singleLinkChecks:true, local:{state:'checked'},
            inlineProviderIds:['virustotal','urlscan'],resourceLabels:{'link:0':'https://example.invalid/'},
            rows:[],scanJob:{state:'blocked',manualAllowed:true,...scanJob}},labels,'',{surface}).shadowRoot;
        const check = (reason,kind='hash',extra={}) => ({configured:true,checks:[{kind,resourceAvailable:true,reason,...extra}]});
        const scenarios = [
            [{manualAllowed:false},'scanNeedConsent','scan-settings:privacy:','privacy'],
            [{providers:{virustotal:check('sender')}},'scanSenderHelp','scan-settings:senders:','senders'],
            [{providers:{virustotal:check('manual')}},'scanManualHelp','scan-settings:scanning:','scanning'],
            [{providers:{virustotal:check('manual','hash',{manualReason:'permission'})}},'scanNeedHostPermission','scan-settings:providers:virustotal','providers','virustotal'],
            [{providers:{virustotal:check('unconfigured','ip')}},'scanNeedKey','scan-settings:providers:ip','providers','ip'],
            [{providers:{urlscan:check('policy','url')}},'scanFullNeedsMaximum','scan-settings:privacy:','privacy'],
            [{providers:{urlscan:check('links_disabled','url')}},'scanLinkReportsDisabled','scan-settings:scanning:','scanning']
        ];
        for (const [job,key,focus,section,provider] of scenarios) {
            const root = render(job);
            const actions = root.querySelector('.scan-actions');
            assert.ok(actions.textContent.includes(catalog[key].message),key);
            assert.equal(actions.textContent.includes('Voraussetzungen siehe unten'),false);
            const before = calls.length;
            actions.querySelector('[data-focus-key="'+focus+'"]').click();
            assert.equal(calls.length,before+1);
            assert.equal(calls.at(-1).action,'openScanSettings');
            assert.equal(calls.at(-1).section,section);
            assert.equal(calls.at(-1).provider,provider);
            if (job.manualAllowed === false) assert.equal(actions.querySelector('[data-focus-key="scan-start"]').disabled,true);
        }
        let root = render({providers:{urlscan:check('transfer_approval','url')}});
        const before = calls.length;
        root.querySelector('[data-focus-key="scan-select-link"]').click();
        assert.equal(root.querySelector('[data-key="overview-resources"]').open,true);
        assert.equal(calls.length,before);
        root = render({providers:{virustotal:check('unconfigured','hash',{resourceAvailable:false})}});
        const actions = root.querySelector('.scan-actions');
        assert.ok(actions.textContent.includes(catalog.scanNoAttachment.message));
        assert.equal(actions.querySelector('[data-focus-key="scan-settings:providers:virustotal"]'),null);
    } finally { dom.window.close(); }
});

test('partial provider errors surface the documented HTTP status, retry time and existing debug report', () => {
    const a = model(), catalog = JSON.parse(fs.readFileSync('_locales/en/messages.json','utf8'));
    const dom = new JSDOM('<html lang="en"><body></body></html>');
    try {
        const retryAt = Date.now()+60000;
        const row = {provider:'virustotal',scope:'hash',resource:'attachment:1',state:'failed',errorCode:'rate_limited',httpStatus:429,retryAt};
        const data = {messageId:7,local:{state:'checked'},rows:[row],scanJob:{state:'incomplete',manualAllowed:true,
            providers:{virustotal:{state:'failed',checks:[{kind:'hash',reason:null,resourceAvailable:true}]}}}};
        const c = vm.createContext({document:dom.window.document,URL,Date,data,labels:a.labels(key=>catalog[key]?.message)});
        const root = vm.runInContext('('+a.render.toString()+')(data,labels)',c).shadowRoot;
        const actions = root.querySelector('.scan-actions');
        assert.match(actions.textContent,/HTTP 429/);
        assert.ok(actions.textContent.includes(catalog.analysisRetryAt.message));
        assert.ok(actions.textContent.includes(new Date(retryAt).toLocaleString('en')));
        assert.ok([...actions.querySelectorAll('button')].some(button=>button.textContent===catalog.apiDebugOpen.message));
    } finally { dom.window.close(); }
});

test('partial verdict and archive status are independent in both provider orders',()=>{
    for (const provider of ['urlscan','hybridanalysis']) {
        const dom = new JSDOM('<html><body></body></html>');
        const c = vm.createContext({document:dom.window.document,URL,Date});
        vm.runInContext(source+'\nglobalThis.a=ThundyAnalysis;',c);
        const catalog = JSON.parse(fs.readFileSync('_locales/de/messages.json'));
        const labels = c.a.labels(key=>catalog[key]?.message || key);
        const other = provider==='urlscan'?'hybridanalysis':'urlscan';
        const data = {local:{state:'checked'},rows:[
            {provider,scope:'url',source:'remote',responses:1,state:'checked',verdict:'malicious'},
            {provider:other,scope:'url',source:'remote',responses:1,state:'failed',errorCode:'rate_limited',httpStatus:429,verdict:'unknown'}
        ],scanJob:{state:'running',completed:1,total:2},journal:{live:[{provider,at:1,phase:'response',httpStatus:200}],warning:'paused'}};
        const root = c.a.render(data,labels).shadowRoot;
        assert.match(root.textContent,/Vorläufige Gesamtbewertung/);
        data.scanJob={state:'incomplete',completed:2,total:2};
        c.a.render(data,labels);
        assert.doesNotMatch(root.textContent,/Vorläufige Gesamtbewertung/);
        assert.equal(root.querySelector('.finding-card h2').textContent,labels.analysisSimpleDanger);
        assert.match(root.querySelector('.scan-results').textContent,/HTTP 429/);
        assert.match(root.textContent,/Archiv voll/);
        assert.match(root.querySelector('.journal').textContent,/HTTP 200/);
        data.scanJob.state='completed';
        data.rows[1] = {...data.rows[0],provider:other};
        c.a.render(data,labels);
        assert.doesNotMatch(root.textContent,/Vorläufige Gesamtbewertung/);
        assert.match(root.textContent,/Archiv voll/);
        dom.window.close();
    }
});

test('provider summaries distinguish a sensitive exclusion, original verdict and Thundy warning',()=>{
 const dom=new JSDOM('<body></body>');
 try {
  const c=vm.createContext({document:dom.window.document,URL,Date});
  vm.runInContext(source+';globalThis.a=ThundyAnalysis;globalThis.results=ThundyProviderResults',c);
  const catalog=JSON.parse(fs.readFileSync('_locales/de/messages.json'));
  const labels=c.a.labels(key=>catalog[key]?.message);
  const data={local:{state:'checked'},rows:[],inlineProviderIds:['hybridanalysis','urlscan'],linkChecks:[
   {ref:'link:0',label:'example.org',results:c.results.linkSummary({report:{finished:true,verdict:'clean',scanners:[{positives:1,total:70}]}})},
   {ref:'link:1',label:'example.com',sensitive:true,results:c.results.linkSummary({})}]};
  const root=c.a.render(data,labels).shadowRoot;
  const entry=root.querySelector('[data-key="link-checks-hybridanalysis"]');
  assert.match(entry.textContent,/1 \/ 2/);
  assert.match(entry.textContent,/Einzelner Treffer/);
  assert.match(entry.textContent,/Anbieterurteil/);
  assert.match(entry.textContent,/Sensibler Link/);
  assert.match(entry.textContent,/\+35/);
  entry.open=true;
  assert.equal(c.a.render(data,labels).shadowRoot.querySelector('[data-key="link-checks-hybridanalysis"]').open,true);
  const results=c.results.linkSummary({report:{verdict:'no specific threat',multiscan_result:0,
   scanners_v2:{clean_dns:{status:'suspicious'},vipre:{status:'no-result'},untrusted_id:{status:'clean'}}}});
  assert.equal(results[0].isolated,false);
  assert.equal(results[0].contribution,35);
  assert.equal(results[0].verdict,'suspicious');
  data.linkChecks=[{ref:'link:0',label:'example.com',results}];
  const detail=c.a.render(data,labels).shadowRoot.querySelector('[data-key="link-checks-hybridanalysis"]').textContent;
  assert.ok(detail.includes('clean_dns · '+labels.analysisVerdict_suspicious));
  assert.match(detail,/vipre.*\+35/);
  assert.doesNotMatch(detail,/Einzelner Treffer|untrusted_id/);
 } finally {dom.window.close();}
});
test('link summary attributes a rejected submission only to its link and distinguishes a partial report',()=>{
 const dom=new JSDOM('<body></body>');
 try {
  const c=vm.createContext({document:dom.window.document,URL,Date});
  vm.runInContext(source+';globalThis.a=ThundyAnalysis;globalThis.results=ThundyProviderResults',c);
  const catalog=JSON.parse(fs.readFileSync('_locales/de/messages.json'));
  const labels=c.a.labels(key=>catalog[key]?.message);
  const data={local:{state:'checked'},rows:[{provider:'hybridanalysis',scope:'url',resource:'link:0',state:'failed',source:'remote',
   verdict:'unknown',errorCode:'rate_limited',httpStatus:429,failures:1,completion:'failed',retryAt:Date.now()+60000}],
   inlineProviderIds:['hybridanalysis','urlscan'],linkChecks:[
    {ref:'link:0',label:'example.org',results:c.results.linkSummary({})},
    {ref:'link:1',label:'example.com',results:c.results.linkSummary({state:'UPLOADED',report:{finished:true,
      verdict:'no specific threat',scanners_v2:{clean_dns:{status:'error'},vipre:{status:'no-result'}}}})}]};
  const root=c.a.render(data,labels).shadowRoot;
  const entry=root.querySelector('[data-key="link-checks-hybridanalysis"]');
  assert.match(entry.querySelector('summary').textContent,/Kontingent.*HTTP 429/);
  const items=entry.querySelectorAll('.service-resource');
  assert.match(items[0].textContent,/HTTP 429/);
  assert.doesNotMatch(items[1].textContent,/HTTP 429/);
  assert.match(items[1].textContent,/unvollständig.*clean_dns.*vipre/i);
  assert.doesNotMatch(root.querySelector('[data-key="link-checks-urlscan"]').textContent,/HTTP 429/);
 } finally {dom.window.close();}
});

for (const inline of [false,true]) test('live partial results finish at 3/3 and reconcile a late report, inline='+inline,()=>{
 const dom=new JSDOM('<html><body></body></html>');
 try {
  const document=dom.window.document;
  const a=model(),catalog=JSON.parse(fs.readFileSync('_locales/de/messages.json'));
  const labels=a.labels(key=>catalog[key]?.message);
  const render=vm.runInContext('('+a.render.toString()+')',vm.createContext({document,URL,Date}));
  const steps=[0,1,2].map(i=>({resource:'link:'+i,provider:'urlhaus',kind:'domain',state:i===2?'running':'checked'}));
  const rows=steps.slice(0,2).map(step=>({...step,verdict:'none',scope:'domain',responses:1}));
  const scanJob={state:'running',completed:2,total:3,steps};
  const data={inlineProviderIds:['urlhaus'],local:{state:'checked',score:0},rows,scanJob};
  const update=()=>render(data,labels,'',inline?{surface:'message'}:{}).shadowRoot;
  const root=update(),progress=document.getElementById('thundy-scan-progress').shadowRoot;
  const title=()=>root.querySelector('.finding-card h2').textContent;
  const tone=()=>progress.querySelector('.finding-badge').dataset.finding;
  assert.equal(root.querySelectorAll('.scan-result').length,3);
  assert.equal(tone(),'partial');
  if(!inline){
    root.querySelector('.scan-results').open=true;
    root.querySelector('.scan-results summary').focus();
  }
  Object.assign(scanJob,{state:'incomplete',completed:3});
  Object.assign(steps[2],{state:'failed',error:'timeout'});
  update();
  assert.equal(progress.querySelector('.scan-state').textContent,labels.scanState_completed);
  assert.match(progress.querySelector('.scan-count').textContent,/3 \/ 3/);
  assert.equal(title(),labels.scanNoThreatYet);
  assert.equal(tone(),'partial');
  assert.doesNotMatch(root.textContent,/Vorläufige Gesamtbewertung/);
  assert.match(root.querySelector('.scan-results').textContent,/Ergebnisse · 2.*Ohne Ergebnis · 1/);
  assert.ok(root.querySelector('.scan-results').textContent.includes(labels.scanFailure_timeout));
  if(!inline){
    assert.ok(root.querySelector('.scan-results').open);
    assert.equal(root.activeElement,root.querySelector('.scan-results summary'));
  }
  rows[0].verdict='suspicious';update();assert.equal(tone(),'suspicious');
  rows[0].verdict='malicious';update();assert.equal(tone(),'malicious');
  rows.length=0;update();assert.equal(title(),labels.scanNoAssessment);
  rows.push(...steps.map(step=>({...step,state:'checked',verdict:'none',responses:1,scope:'domain'})));
  scanJob.state='completed';update();assert.equal(tone(),'none');
  assert.equal(progress.querySelector('[role=progressbar]').getAttribute('aria-valuenow'),'3');
 } finally {dom.window.close();}
});
