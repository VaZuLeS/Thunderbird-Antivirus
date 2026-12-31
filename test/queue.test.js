const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=file=>fs.readFileSync(file,'utf8');

test('quota parser preserves long absolute and relative deadlines',()=>{
    const gateway=vm.runInNewContext(source('api_gateway.js')+';apiGateway',{});
    const policy={action:'search',host:'urlscan.io',maxSeconds:86400};
    const result=gateway.rateHeaders({status:429,headers:new Headers({'retry-after':'172800','x-rate-limit-reset-after':'259200'})},policy);
    assert.equal(result.seconds,259200);
    const date=new Date(Date.now()+172800000).toUTCString();
    assert.ok(gateway.rateHeaders({status:429,headers:new Headers({'retry-after':date})}).seconds>172798);
});

test('policy defaults and independent per-provider overrides',()=>{
    const q=vm.runInNewContext(source('queue_store.js')+';ThundyQueue',{});
    for(const kind of ['hash','search','report'])assert.equal(q.auto({},{kind}),true);
    for(const kind of ['url','file'])assert.equal(q.auto({},{kind}),false);
    const prefs={urlscan:{url:true,report:false,delay:35}};
    assert.equal(q.auto(prefs,{kind:'url',provider:'urlscan'}),true);
    assert.equal(q.auto(prefs,{kind:'url',provider:'hybridanalysis'}),false);
    assert.equal(q.auto(prefs,{kind:'report',provider:'urlscan'}),false);
    assert.equal(q.wait(prefs,'urlscan'),35000);
    assert.equal(q.classify(401),'key');
    assert.equal(q.classify(429),'quota');
    assert.equal(q.classify(503),'server');
    assert.equal(q.classify(0,Error('TIER_BLOCKS_REQUEST')),'privacy');
});

test('real IndexedDB, cross-page gateway and queue UI', {skip:!process.env.THUNDY_TEST_BROWSER},async t=>{
    const browser=await require('playwright').chromium.launch({executablePath:process.env.THUNDY_TEST_BROWSER,headless:true});
    t.after(()=>browser.close());
    const context=await browser.newContext();
    const errors=[];
    await context.route('**/*',route=>{
        const url=new URL(route.request().url());
        if(url.origin!=='https://queue.test')return route.abort();
        return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
    });
    async function setup(){
        const page=await context.newPage();
        page.on('pageerror',err=>errors.push(err.message));
        await page.goto('https://queue.test/');
        await page.evaluate(()=>{
            window.now=Date.now();
            Date.now=()=>now;
            window.calls=[];
            window.browser={runtime:{sendMessage:async()=>{},onMessage:{addListener(){}}},
                storage:{local:{get:async()=>({externalAnalysisConsent:true,privacyTier:'max'})}},
                permissions:{contains:async()=>true},messages:{get:async id=>({id,headerMessageId:'example',size:10})}};
            window.ThundyI18n={language:()=> 'de',ready:Promise.resolve()};
            window.fetch=async url=>{
                calls.push(url);
                if(url.includes('urlscan')&&calls.length===1)return new Response('{}',{status:429,headers:{'retry-after':'172800'}});
                return new Response('{}',{status:200});
            };
        });
        for(const name of ['provider_registry.js','queue_store.js','api_gateway.js'])await page.addScriptTag({content:source(name)});
        return page;
    }
    const a=await setup();
    const results=await a.evaluate(async()=>{
        const opts={analysisContext:{messageId:7}};
        const url='https://urlscan.io/api/v1/search/?q=example';
        const [first,...waiting]=await Promise.all(Array.from({length:6},()=>apiGateway.fetchWithTimeout(url,opts)));
        if(!waiting.every(r=>r.localBackoff))throw Error('queued request escaped quota');
        const result=await apiGateway.fetchWithTimeout('https://urlscan.io/api/v1/result/abc/',opts);
        await apiGateway.fetchWithTimeout('https://www.virustotal.com/api/v3/files/abc',opts);
        return [first.status,result.localBackoff,calls.length,(await ThundyQueue.all('jobs')).length];
    });
    assert.deepEqual(results,[429,true,2,2]);
    await a.close();
    const b=await setup();
    await b.evaluate(html=>{document.body.innerHTML=(new DOMParser().parseFromString(html,'text/html')).body.innerHTML;},source('queue.html'));
    await b.addScriptTag({content:source('queue_ui.js')});
    await b.waitForSelector('#list tbody tr',{timeout:4000});
    assert.equal(await b.locator('#list tbody tr').count(),2);
    await b.locator('#filters select').first().selectOption('yesterday');
    assert.equal(await b.locator('#list tbody tr').count(),0);
    await b.locator('#filters select').first().selectOption('both');
    assert.equal(await b.locator('#list tbody tr').count(),2);
    const state=await b.evaluate(async()=>{
        const q=ThundyQueue;
        const [row]=await q.all('jobs');
        await q.suspend('urlscan',30);
        const until=(await q.block('urlscan')).until;
        await apiGateway.fetchWithTimeout('https://urlscan.io/api/v1/result/abc/',{analysisContext:{messageId:7}});
        const count=calls.length;
        now=until;
        const claims=await Promise.all([q.claim(row.id,true,{}),q.claim(row.id,true,{})]);
        await q.record(row,'done',{success:true,sent:true,status:200});
        now+=31*86400000;
        await q.clean({days:0});
        const retained=(await q.history(row.id)).length;
        await q.clean({days:30});
        return [count,claims.filter(Boolean).length,retained>0,(await q.history(row.id)).length,(await q.all('jobs')).length];
    });
    assert.deepEqual(state,[0,1,true,0,1]);
    // Drive the real scheduler with an injected alarm and a single synthetic scan.
    const c=await setup();
    await c.evaluate(()=>{
        window.dispatches=[];
        window.alarm=null;
        browser.alarms={create:async(name,options)=>{window.alarm=options.when;},onAlarm:{addListener:fn=>window.fire=()=>fn({name:'thundy-retry'})}};
        browser.action={onClicked:{addListener(){}},setBadgeText:async()=>{},setTitle:async()=>{}};
        browser.storage.onChanged={addListener(){}};
        browser.runtime.getURL=s=>'https://queue.test/'+s;
        window.ThundyScans={
            async start(message,{retry}){
                dispatches.push(retry.id);
                await ThundyQueue.record(retry,'done',{success:true,status:200,sent:true});
                return {id:1};
            },
            async settled(){},get(){return {id:1,state:'completed'};}
        };
    });
    await c.addScriptTag({content:source('queue_worker.js')});
    await c.waitForFunction(()=>window.alarm);
    await c.evaluate(async()=>{
        const q=ThundyQueue;
        const entry=await q.suspend('hybridanalysis',120);
        for(const kind of ['url','report']){
            const item=await q.describe({messageId:88},'hybridanalysis',kind);
            await q.record(item,'quota',{until:entry.until});
        }
        window.until=entry.until;
        fire();
    });
    await c.waitForFunction(()=>alarm===until);
    assert.deepEqual(await c.evaluate(()=>dispatches),[]);
    await c.evaluate(()=>{now=until;fire();fire();});
    await c.waitForFunction(()=>dispatches.length===1);
    const jobs=await c.evaluate(async()=>(await ThundyQueue.all('jobs')).filter(j=>j.provider==='hybridanalysis').map(j=>[j.kind,j.status]).sort());
    assert.deepEqual(jobs,[['report','done'],['url','waiting']]);
    await c.evaluate(async()=>{
        const q=ThundyQueue;
        const item=await q.describe({messageId:90},'virustotal','hash');
        const row=await q.record(item,'network',{sent:true});
        for(let i=0;i<3;i++){
            now=(await q.get(row.id)).next;
            await q.claim(row.id,false,{});
            await q.record(item,'network',{sent:true});
        }
        const stopped=await q.get(row.id);
        if(stopped.status!=='failed'||stopped.retries!==3||await q.claim(row.id,false,{}))throw Error('retry cap');
        if(!(await q.claim(row.id,true,{})))throw Error('manual retry unavailable');
    });
    await c.evaluate(async()=>{
        const q=ThundyQueue;
        const url='https://hybrid-analysis.com/api/v2/quick-scan/file';
        const ctx={messageId:99,queueRefs:['attachment:1.2']};
        const file=await q.describe(ctx,'hybridanalysis','file');
        const row=await q.record(file,'unconfirmed',{sent:true,status:201});
        now+=86400000;
        if(await q.claim(row.id,true,{})||await q.claim(row.id,false,{hybridanalysis:{file:true}}))throw Error('ambiguous retry');
        let sends=0;
        const run=analysisContext=>q.run(url,{analysisContext,method:'POST',authorizeTransfer(){}},async state=>{
            sends++;state.sent=true;
            return {status:201};
        });
        for(const candidate of [ctx,{...ctx,queueRetry:row.id,freshUploadApproval:true}]){
            await run(candidate).then(()=>{throw Error('unexpected resend');},e=>{if(e.message!=='TRANSFER_APPROVAL_REQUIRED')throw e;});
        }
        await run({...ctx,freshUploadApproval:true});
        if(sends!==1||(await q.get(row.id)).status!=='done')throw Error('new approval lost');
    });
    assert.deepEqual(errors,[]);
});
