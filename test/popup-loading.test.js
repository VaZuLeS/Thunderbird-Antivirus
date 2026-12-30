const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {JSDOM}=require('jsdom');

async function popup(record, lang='de', overrides={}) {
 const dom=new JSDOM(fs.readFileSync('popup.html','utf8'),{url:'https://addon.invalid/popup.html'});
 const catalog=JSON.parse(fs.readFileSync('_locales/'+lang+'/messages.json'));
 const requests=[],reads=[],messages=[],listeners=[];
 const browser={
  tabs:{query:async()=>[{id:1}]},messageDisplay:{getDisplayedMessages:async()=>({messages:[{id:7,headerMessageId:'fixture',subject:'Fixture',author:'sender@example.invalid'}]})},
  storage:{local:{get:async()=>overrides.localOnly?{externalAnalysisConsent:false}:{apikey:'fixture',externalAnalysisConsent:true}},onChanged:{addListener(){}}},
  permissions:{contains:async()=>true},
  runtime:{onMessage:{addListener:fn=>listeners.push(fn)},getURL:p=>'https://addon.invalid/'+p,openOptionsPage(){},sendMessage:async request=>{
   reads.push(request.action);
   if(overrides[request.action])return await overrides[request.action](request);
   messages.push(structuredClone(request));
   if(request.action==='getMessageAnalysisRecord')return {success:true,record};
   if(request.action==='getMessageAnalysis')return {success:true,messageId:7,local:{state:'checked'},rows:[],availability:{}};
   if(request.action==='getLocalRisk')return {threat:{score:0,reasons:[]}};
   if(['uploadAttachment','downloadDisarmed','scanUrl'].includes(request.action))return {status:'error',message:'Controlled refusal'};
   return {success:true};
  }}
 };
 const context=vm.createContext({document:dom.window.document,window:dom.window,URL,TextEncoder,console,
  browser,openDB:async()=>({close(){}}),setTimeout:overrides.setTimeout||setTimeout,clearTimeout:overrides.clearTimeout||clearTimeout,
  ThundyI18n:{get:(key,args=[])=>{
   const item=catalog[key];return (item?.message||key).replace(/\$([A-Z0-9_]+)\$/g,(all,name)=>{
    const placeholder=item?.placeholders?.[name.toLowerCase()];return placeholder ? placeholder.content.replace(/\$(\d+)/g,(_,i)=>String(args[Number(i)-1]??'')) : all;
   });
  },number:value=>value,date:value=>new Date(value).toLocaleString()},
  fetch:async url=>{requests.push(url);throw Error('No network expected');}});
 vm.runInContext((fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('analysis_status.js','utf8')),context);
 const source=(fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('api.js','utf8')).replace(/^\(async \(\) => \{/m,'async function initializePopup() {').replace(/\}\)\(\);/m,'}');
 vm.runInContext(source,context);
 if (!overrides.useConfirmation) context.confirmPopupTransfer = request => browser.runtime.sendMessage({
  ...request,action:request.partName?'uploadAttachment':'scanUrl'
 });
 await context.initializePopup();
 await new Promise(setImmediate);
 return {dom,context,requests,reads,messages,catalog,notify:async()=>{for(const fn of listeners)fn({action:"analysisStatusChanged",messageId:7});await new Promise(setImmediate);},close:()=>{dom.window.dispatchEvent(new dom.window.Event('pagehide'));dom.window.close();}};
}

test('opening the popup tolerates optional Hybrid Analysis field shapes without losing other stored results',async()=>{
 const record={links:[
  {url:'https://first.example.invalid',state:'KNOWN',hybrid_sha256:'a',report:{state:'COMPLETE',threat_score:90,verdict:'malicious',tags:'phishing',scanners:[null,{name:'scanner',anti_virus_results:{}}]}},
  {url:'https://second.example.invalid',state:'KNOWN',hybrid_sha256:'b',report:{state:'COMPLETE',threat_score:10,verdict:'clean',tags:['pdf']}}
 ]};
 const f=await popup(record);try{
  assert.doesNotThrow(()=>f.context.renderReport({json_data:record.links[0].report,attachmentName:record.links[0].url,hybrid_sha:'a'}));
  assert.equal(f.dom.window.document.getElementById('unexpected-error-msg'),null);
  const text=f.dom.window.document.getElementById('hybrid_analysis_api_content').textContent;
  assert.ok(text.includes('first.example.invalid'),text);assert.ok(text.includes('second.example.invalid'));
  assert.ok(text.includes('phishing'));assert.equal(f.requests.length,0);
  assert.ok(!text.includes('undefined'));
 }finally{f.close();}
});

test('late provider snapshots preserve a rescan in flight and its feedback only on the matching attachment',async()=>{
 const scheduled=[];
 let revision=0,finish,calls=0;
 const record={attachments:['1.2','1.3'].map(partName=>({partName,attachment_name:partName+'.html',
  hybrid_sha256:'a'.repeat(64),state:'KNOWN',report:{state:'COMPLETE',verdict:'clean'}}))};
 const f=await popup(record,'en',{
  getMessageAnalysis:async()=>({success:true,messageId:7,local:{state:'checked'},rows:[],scanJob:{id:'job',completed:revision}}),
  uploadAttachment:request=>{calls++;assert.equal(request.partName,'1.2');return new Promise(resolve=>{finish=resolve;});},
  setTimeout:(callback,delay)=>{if(delay===150)scheduled.push(callback);return scheduled.length;},clearTimeout(){}
 });
 const refresh=async()=>{revision++;await f.notify();assert.equal(scheduled.length,1);scheduled.shift()();await new Promise(setImmediate);};
 try{
  const doc=f.dom.window.document;
  const buttons=()=>[...doc.querySelectorAll('#hybrid_analysis_api_content button[id^="btn-rescan-"]')];
  const status=b=>doc.getElementById(b.getAttribute('aria-describedby')).textContent;
  const [first,second]=buttons();
  first.click();
  await refresh();
  assert.ok(first.isConnected&&first.disabled);
  buttons()[0].click();
  assert.equal(calls,1);
  finish({status:'error',code:'EXTERNAL_ANALYSIS_DISABLED'});
  await new Promise(setImmediate);
  record.attachments.reverse();
  await refresh();
  assert.equal(buttons()[1],first);
  assert.equal(buttons()[0],second);
  assert.equal(status(first),f.catalog.scanNeedConsent.message);
  assert.equal(status(second),'');
  assert.equal(first.disabled,false);
  record.attachments[1].report.verdict='malicious';
  await refresh();
  assert.equal(first.isConnected,false);
  assert.equal(status(buttons()[1]),'');
  assert.equal(calls,1);
 }finally{f.close();}
});

test('stale report reads cannot replace newer cards or clear them on failure',async()=>{
 const scheduled=[],pending=[];
 let revision=0;
 const snapshot=scope=>({success:true,reportScope:scope,record:{attachments:[{
  partName:'1.2',attachment_name:'report.pdf',hybrid_sha256:'a'.repeat(64),state:'KNOWN',
  report:{state:'COMPLETE',verdict:'clean'}
 }]}});
 const f=await popup({},'en',{
  getMessageAnalysis:async()=>({success:true,messageId:7,local:{state:'checked'},rows:[],scanJob:{id:'job',completed:revision}}),
  getMessageAnalysisRecord:()=>revision===0?snapshot('initial'):new Promise((resolve,reject)=>pending.push({resolve,reject})),
  setTimeout:(callback,delay)=>{if(delay===150)scheduled.push(callback);return scheduled.length;},clearTimeout(){}
 });
 const button=()=>f.dom.window.document.querySelector('#hybrid_analysis_api_content button[id^="btn-rescan-"]');
 try{
  const initial=button();
  for(revision=1;revision<=3;revision++){await f.notify();scheduled.shift()();}
  assert.equal(pending.length,3);
  pending[2].resolve(snapshot('new'));
  await new Promise(setImmediate);
  const latest=button();
  assert.ok(latest&&latest!==initial);
  pending[1].resolve(snapshot('old'));
  pending[0].reject(Error('previous read failed'));
  await new Promise(setImmediate);
  assert.equal(button(),latest);
 }finally{f.close();}
});

test('the first source snapshot leaves freshly rendered report controls in place',async()=>{
 const scheduled=[];
 let state='idle';
 const record={attachments:[{partName:'1.2',attachment_name:'report.pdf',hybrid_sha256:'fixture-hash',
  state:'KNOWN',report:{state:'COMPLETE',verdict:'clean'}}]};
 const f=await popup(record,'en',{
  getMessageAnalysis:async()=>({success:true,messageId:7,local:{state:'checked'},rows:[],scanJob:{id:'job',state}}),
  setTimeout:(callback,delay)=>{if(delay===150)scheduled.push(callback);return scheduled.length;},
  clearTimeout(){}
 });
 try {
  const report=()=>f.dom.window.document.querySelector('#hybrid_analysis_api_content button');
  const initial=report();
  assert.ok(initial);
  assert.equal(scheduled.length,0);
  assert.equal(f.reads.filter(action=>action==='getMessageAnalysisRecord').length,1);
  state='completed';
  record.attachments[0].report.verdict='malicious';
  await f.notify();
  assert.equal(scheduled.length,1);
  scheduled[0]();
  await new Promise(setImmediate);
  assert.notEqual(report(),initial);
  assert.equal(f.reads.filter(action=>action==='getMessageAnalysisRecord').length,2);
 } finally {f.close();}
});

test('the popup discloses the recipient, full URL and visibility before sending, and permits cancellation', async () => {
 const url = 'https://example.invalid/path?sample=confirmed#section';
 const calls = [];
 const f = await popup({},'en',{
  useConfirmation:true,
  prepareProviderTransfer:async request=>{calls.push(request.action);return {success:true,id:'ticket',target:url,provider:'urlscan.io',visibility:'unlisted'};},
  cancelProviderTransfer:async request=>{calls.push(request.action);return {success:true};},
  submitProviderTransfer:async request=>{calls.push(request);return {status:'success'};}
 });
 try {
  const proto = f.dom.window.HTMLDialogElement.prototype;
  if (!proto.showModal) proto.showModal = function(){this.setAttribute('open','');};
  if (!proto.close) proto.close = function(value){this.returnValue=value;this.dispatchEvent(new f.dom.window.Event('close'));};
  const check = () => f.context.confirmPopupTransfer({provider:'urlscan',url,messageId:7});
  let result = check();
  await new Promise(setImmediate);
  const dialog = () => f.dom.window.document.querySelector('.transfer-confirmation');
  assert.ok(dialog().textContent.includes(url));
  assert.ok(dialog().textContent.includes('urlscan.io'));
  assert.ok(dialog().textContent.includes(f.catalog.transferVisibility.message));
  assert.deepEqual(calls,['prepareProviderTransfer']);
  dialog().querySelector('button').click();
  assert.equal((await result).status,'cancelled');
  result = check();
  await new Promise(setImmediate);
  dialog().querySelectorAll('button')[1].click();
  assert.equal((await result).status,'success');
  assert.equal(calls.at(-1).id,'ticket');
  assert.equal(calls.at(-1).action,'submitProviderTransfer');
 } finally { f.close(); }
});

test('malformed neighboring resource entries do not abort a valid stored popup report',async()=>{
 const record={attachments:{unexpected:true},links:[null,{url:'https://valid.example.invalid',state:'KNOWN',hybrid_sha256:'b',report:{state:'COMPLETE',verdict:'malicious'}}]},before=JSON.stringify(record);
 const f=await popup(record);try{
  assert.equal(f.dom.window.document.getElementById('unexpected-error-msg'),null);
  const text=f.dom.window.document.getElementById('hybrid_analysis_api_content').textContent;
  assert.ok(text.includes('valid.example.invalid'));assert.ok(text.includes(f.catalog.analysisStoredDataIncomplete.message));
  assert.equal(JSON.stringify(record),before);assert.equal(f.requests.length,0);
 }finally{f.close();}
});

test('stored report actions bind after fragment rendering and remain separate for equal attachment hashes',async()=>{
 const record={attachments:['1.2','1.3'].map(partName=>({partName,attachment_name:'same.html',hybrid_sha256:'same-hash',state:'KNOWN',report:{state:'COMPLETE',verdict:'clean',threat_score:0}}))};
 const before=JSON.stringify(record),f=await popup(record);
 try{
  const area=f.dom.window.document.getElementById('hybrid_analysis_api_content');
  const rescans=[...area.querySelectorAll('button')].filter(b=>b.textContent===f.catalog.ui_034.message);
  const downloads=[...area.querySelectorAll('button')].filter(b=>b.textContent===f.catalog.ui_035.message);
  assert.equal(rescans.length,2);assert.equal(downloads.length,2);
  assert.equal(f.messages.filter(m=>['uploadAttachment','downloadDisarmed'].includes(m.action)).length,0);
  rescans[0].click();rescans[0].dispatchEvent(new f.dom.window.MouseEvent('click',{bubbles:true}));
  downloads[1].click();await new Promise(setImmediate);
  assert.deepEqual(f.messages.filter(m=>['uploadAttachment','downloadDisarmed'].includes(m.action)).map(m=>({action:m.action,messageId:m.messageId,partName:m.partName})),[
   {action:'uploadAttachment',messageId:7,partName:'1.2'},
   {action:'downloadDisarmed',messageId:7,partName:'1.3'}
  ]);
  const ids=[...area.querySelectorAll('[id]')].map(n=>n.id);assert.equal(new Set(ids).size,ids.length);
  for(const button of [...rescans,...downloads]){
   const status=f.dom.window.document.getElementById(button.getAttribute('aria-describedby'));
   assert.ok(status);assert.equal(status.closest('.card'),button.closest('.card'));
  }
  assert.equal(rescans[1].disabled,false);assert.equal(downloads[0].disabled,false);
  assert.equal(f.dom.window.document.getElementById(rescans[1].getAttribute('aria-describedby')).textContent,'');
  assert.equal(f.dom.window.document.getElementById(downloads[0].getAttribute('aria-describedby')).textContent,'');
  assert.equal(f.dom.window.document.getElementById(rescans[0].getAttribute('aria-describedby')).textContent,f.catalog.scanTransferInterrupted.message);
  assert.equal(JSON.stringify(record),before);assert.equal(f.requests.length,0);
 }finally{f.close();}
});

test('replacing a report binds its new controls and detached or closed report controls stay inert',async()=>{
 const record={attachments:[{partName:'1.2',attachment_name:'fixture.html',hybrid_sha256:'hash',state:'KNOWN',report:{state:'COMPLETE'}}]},f=await popup(record);
 try{
  const area=f.dom.window.document.getElementById('hybrid_analysis_api_content'),old=area.querySelector('button'),oldCard=old.closest('.card');
  const card=f.context.render_hybrid_report_ui({hybrid_sha:'hash',attachmentName:'fixture.html',messageId:7,partName:'1.2',headerMessageId:'fixture',json_data:{state:'COMPLETE'}},area,oldCard);
  old.click();assert.equal(f.messages.some(m=>m.action==='uploadAttachment'),false);
  card.querySelector('button').click();await new Promise(setImmediate);
  assert.equal(f.messages.filter(m=>m.action==='uploadAttachment').length,1);
  f.dom.window.dispatchEvent(new f.dom.window.Event('pagehide'));
  for(const button of card.querySelectorAll('button'))button.click();await new Promise(setImmediate);
  assert.equal(f.messages.filter(m=>['uploadAttachment','downloadDisarmed'].includes(m.action)).length,1);
 }finally{f.close();}
});

test('an unbound report remains read-only and never enables an attachment action',async()=>{
 const f=await popup({});try{
  const area=f.dom.window.document.getElementById('hybrid_analysis_api_content');
  const card=f.context.render_hybrid_report_ui({hybrid_sha:'legacy',attachmentName:'unbound.html',json_data:{state:'COMPLETE'}},area);
  assert.equal(card.querySelectorAll('button').length,1);assert.equal(card.querySelector('button').disabled,true);
  card.querySelector('button').click();assert.equal(f.messages.some(m=>['uploadAttachment','downloadDisarmed','scanUrl'].includes(m.action)),false);
 }finally{f.close();}
});

test('URL report rescan uses the bound URL action and offers no local attachment download',async()=>{
 const url='https://target.example.invalid/page.html';
 const f=await popup({links:[{url,hybrid_sha256:'url-hash',state:'KNOWN',report:{state:'COMPLETE',verdict:'clean',threat_score:0}}]});
 try{
  const area=f.dom.window.document.getElementById('hybrid_analysis_api_content');
  const button=[...area.querySelectorAll('button')].find(b=>b.textContent===f.catalog.ui_034.message);
  button.click();await new Promise(setImmediate);
  const actions=f.messages.filter(m=>['scanUrl','uploadAttachment','downloadDisarmed'].includes(m.action));
  assert.equal(actions.length,1);assert.equal(actions[0].action,'scanUrl');
  assert.equal(actions[0].url,url);assert.equal(actions[0].messageId,7);assert.equal(actions[0].headerMessageId,'fixture');
  assert.equal([...area.querySelectorAll('button')].some(b=>b.textContent===f.catalog.ui_035.message),false);
  assert.equal(f.requests.length,0);
 }finally{f.close();}
});

test('one unreadable stored protocol does not erase its neighboring report or rewrite stored data',async()=>{
 const record={links:[
  {url:'https://broken.example.invalid',state:'KNOWN',hybrid_sha256:'a',report:{state:'COMPLETE',analysis_start_time:{toString:null,valueOf:null}}},
  {url:'https://valid.example.invalid',state:'KNOWN',hybrid_sha256:'b',report:{state:'COMPLETE',threat_score:90,verdict:'malicious'}}
 ]},before=JSON.stringify(record);
 const f=await popup(record);try{
  const content=f.dom.window.document.getElementById('hybrid_analysis_api_content');
  assert.equal(f.dom.window.document.getElementById('unexpected-error-msg'),null);
  assert.ok(content.textContent.includes(f.catalog.reportDisplayFailed.message));
  assert.ok(content.textContent.includes('valid.example.invalid'));
  assert.equal(JSON.stringify(record),before);assert.equal(f.requests.length,0);
 }finally{f.close();}
});

test('missing scores stay unknown and malformed optional fields have six-language notices',async()=>{
 for(const lang of ['en','de','fr','es','it','pl']){
  const f=await popup({attachments:[{attachment_name:'fixture.bin',partName:'1.2',state:'KNOWN',hybrid_sha256:'a',report:{state:'COMPLETE',threat_score:null,tags:{},scanners:{}}}]},lang);
  try{
   const content=f.dom.window.document.getElementById('hybrid_analysis_api_content');
   assert.equal(f.dom.window.document.getElementById('unexpected-error-msg'),null);
   assert.ok(content.textContent.includes(f.catalog.reportFieldsUnavailable.message));
   assert.ok(content.textContent.includes(f.catalog.providerUnknown.message));
   assert.equal(content.querySelector('.text-success'),null);assert.equal(f.requests.length,0);
  }finally{f.close();}
 }
});

test('popup renders unified threatIntel (URLhaus, AbuseIPDB) and urlscan.io link verdicts offline without network requests',async()=>{
 const record={
  threatIntel:{
   urlhausDomains:['malware-drop.example.invalid'],
   maliciousIps:['203.0.113.99'],
   ipReputationProvider:'abuseipdb'
  },
  links:[
   {
    url:'https://phish-login.example.invalid/auth',
    state:'UNKNOWN',
    urlscan:{status:'MALICIOUS_VISUAL',reasons:['Visueller Phishing-Verdacht: Seite imitiert PayPal'],observedAt:1700000000000}
   }
  ]
 };
 const f=await popup(record,'de');
 try{
  const content=f.dom.window.document.getElementById('hybrid_analysis_api_content').textContent;
  assert.ok(content.includes('malware-drop.example.invalid'),content);
  assert.ok(content.includes('203.0.113.99'),content);
  assert.ok(content.includes('AbuseIPDB'),content);
  assert.ok(content.includes('urlscan.io Ergebnisse:'),content);
  assert.ok(content.includes('MALICIOUS_VISUAL'),content);
  assert.ok(content.includes('Visueller Phishing-Verdacht: Seite imitiert PayPal'),content);
  assert.equal(f.requests.length,0);
 }finally{f.close();}
});


test('local popup score loads while the source snapshot is stalled without external services',async()=>{
 for(const score of [0,40,100]){
  let release;const pending=new Promise(resolve=>release=resolve);
  const f=await popup({attachments:[],links:[]},'de',{localOnly:true,getMessageAnalysis:()=>pending,getLocalRisk:async()=>({threat:{score,reasons:score?['Local warning']:[],coverage:{state:'checked'}}})});
  try{const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'checked');assert.ok(card.querySelector('.risk-score').textContent.includes(score+' / 100'));assert.equal(card.closest('[hidden]'),null);assert.equal(f.requests.length,0);assert.ok(f.reads.includes('getLocalRisk'));const root=f.dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.ok([...root.querySelectorAll('.local-score')].some(n=>!n.closest('[hidden]')&&n.textContent.includes(score+' / 100')));}
  finally{f.close();release({success:false});}
 }
});
test('invalid or missing local popup results show unavailable without inventing a zero',async()=>{
 for(const threat of [undefined,{score:null},{score:'0'},{score:NaN},{score:0,coverage:{state:'failed'}}]){
  const f=await popup({},'de',{localOnly:true,getLocalRisk:async()=>({threat})});
  try{const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'failed');assert.ok(!card.querySelector('.risk-score').textContent.includes('0 / 100'));assert.equal(card.querySelector('progress'),null);assert.equal(f.requests.length,0);}finally{f.close();}
 }
});
test('a popup closed before its local answer does not apply that late score',async()=>{
 let release;const pending=new Promise(resolve=>release=resolve),f=await popup({},'de',{getLocalRisk:()=>pending});
 const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'pending');f.dom.window.dispatchEvent(new f.dom.window.Event('pagehide'));
 release({threat:{score:100,reasons:[]}});await new Promise(setImmediate);assert.equal(card.dataset.state,'pending');f.close();
});

test('a local popup timeout stays unavailable after its delayed answer arrives',async()=>{
 let expire,release;const pending=new Promise(resolve=>release=resolve);
 const f=await popup({},'de',{getMessageAnalysis:async()=>({success:false}),getLocalRisk:()=>pending,setTimeout:(fn,ms)=>ms===5000?(expire=fn,'local-deadline'):setTimeout(fn,ms),clearTimeout:id=>{if(id!=='local-deadline')clearTimeout(id);}});
 try{expire();await new Promise(setImmediate);const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'failed');assert.ok(!card.textContent.includes('0 / 100'));release({threat:{score:100,reasons:[]}});await new Promise(setImmediate);assert.equal(card.dataset.state,'failed');}finally{f.close();}
});

function localAssessment(revision,runtimeId='runtime-a',extra={}){return {runtimeId,revision,messageId:7,observedAt:Date.now(),...extra};}
function localSource(score,revision,runtimeId='runtime-a',extra={}){return {success:true,messageId:7,rows:[],availability:{},local:{state:'checked',score,reasons:[],assessment:localAssessment(revision,runtimeId,extra)}};}

test('source-only score changes update the popup without a job or provider-row change',async()=>{
 let source=localSource(0,1),calls=0;
 const f=await popup({},'de',{getMessageAnalysis:async()=>source,getLocalRisk:async()=>{calls++;return {threat:{score:0,reasons:[],assessment:localAssessment(1)}};},setTimeout:(fn,ms)=>ms===150?'refresh-suppressed':setTimeout(fn,ms),clearTimeout:id=>{if(id!=='refresh-suppressed')clearTimeout(id);}});
 try{const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.querySelector('progress').value,0);source=localSource(100,2);await f.notify();assert.equal(card.querySelector('progress').value,100);assert.equal(calls,1);
  source=localSource(0,1);await f.notify();assert.equal(card.querySelector('progress').value,100);
  const root=f.dom.window.document.getElementById('thundy-analysis-status').shadowRoot;assert.ok(root.textContent.includes('100'));
 }finally{f.close();}
});

test('older successful and failed replies cannot replace a newer source assessment',async()=>{
 for(const failed of [false,true]){
  let release,source=localSource(100,3);
  const f=await popup({},'de',{getMessageAnalysis:async()=>source,getLocalRisk:()=>new Promise(resolve=>{release=resolve;}),setTimeout:(fn,ms)=>ms===150?'refresh-suppressed':setTimeout(fn,ms),clearTimeout:id=>{if(id!=='refresh-suppressed')clearTimeout(id);}});
  try{release(failed?{status:'error',assessment:localAssessment(1)}:{threat:{score:0,reasons:[],assessment:localAssessment(1)}});await new Promise(setImmediate);const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'checked');assert.equal(card.querySelector('progress').value,100);
   source=localSource(40,1,'runtime-b');await f.notify();assert.equal(card.querySelector('progress').value,40);source=localSource(0,99,'runtime-a');await f.notify();assert.equal(card.querySelector('progress').value,40);
  }finally{f.close();}
 }
});

test('a timed-out local request cannot reappear through the source event channel',async()=>{
 let expire,request,source={success:false};
 const f=await popup({},'de',{getMessageAnalysis:async()=>source,getLocalRisk:r=>{request=r;return new Promise(()=>{});},setTimeout:(fn,ms)=>ms===5000?(expire=fn,'deadline'):ms===150?'refresh-suppressed':setTimeout(fn,ms),clearTimeout:id=>{if(!['deadline','refresh-suppressed'].includes(id))clearTimeout(id);}});
 try{expire();await new Promise(setImmediate);const card=f.dom.window.document.querySelector('.local-risk');assert.equal(card.dataset.state,'failed');source=localSource(0,1,'runtime-a',{requestId:request.requestId});await f.notify();assert.equal(card.dataset.state,'failed');source=localSource(100,2);await f.notify();assert.equal(card.querySelector('progress').value,100);}
 finally{f.close();}
});

test('sent but unassigned uploads remain explicit and cannot be retried by either button in all six languages',async()=>{
 for(const lang of ['en','de','fr','es','it','pl'])for(const kind of ['rescan','upload']){
  let calls=0;
  const record={attachments:[{partName:'1.2',attachment_name:'file.html',hybrid_sha256:'a'.repeat(64),state:'KNOWN',report:{state:'COMPLETE',verdict:'clean'}}]};
  const f=await popup(record,lang,{uploadAttachment:async()=>{calls++;return {status:'error',code:'RESOURCE_MISMATCH',uploadSent:true,message:'Controlled sent but unassigned'};}});
  try{let button;
   if(kind==='rescan')button=[...f.dom.window.document.querySelectorAll('#hybrid_analysis_api_content button')].find(b=>b.textContent===f.catalog.ui_034.message);
   else{const doc=f.dom.window.document;button=doc.createElement('button');const status=doc.createElement('p');status.id='upload-status-manual-fixture';doc.body.append(button,status);button.addEventListener('click',f.context.handleUploadClick({hash:'a'.repeat(64),safeHash:'manual-fixture',attachmentName:'file.html',messageId:7,partName:'1.2',headerMessageId:'fixture'}));}
   assert.ok(button);button.click();await new Promise(setImmediate);assert.equal(calls,1);assert.equal(button.disabled,true);
   assert.equal(kind==='rescan'?button.textContent:button.innerText,f.catalog.uploadSentLabel.message);
   button.click();await new Promise(setImmediate);assert.equal(calls,1);assert.equal(f.requests.length,0);
  }finally{f.close();}
 }
});
