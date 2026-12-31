/* Shared by the background and popup. Never persist request bodies or headers. */
const ThundyQueue = (() => {
    const alarm = 'thundy-retry';
    const days = [1,7,14,30,60,90,180,365,0];
    const automatic = ['report','hash','search'];
    const transfers = ['url','file'];
    const temporary = ['quota','timeout','network','server','busy'];
    let connection;
    const memory = new Map();
    const locks = (name, fn) => navigator.locks.request('thundy-queue-'+name, fn);
    async function database() {
        if (!connection) connection = new Promise((resolve,reject) => {
            const req = indexedDB.open('ThundyCheckQueue',1);
            req.onupgradeneeded = () => {
                const db = req.result;
                db.createObjectStore('blocks',{keyPath:'provider'});
                const jobs = db.createObjectStore('jobs',{keyPath:'id'});
                for (const key of ['source','created','status','provider','reason','severity','risk','next','finished'])
                    jobs.createIndex(key,key);
                const history = db.createObjectStore('history',{autoIncrement:true});
                history.createIndex('job','job');
                history.createIndex('time','time');
            };
            req.onsuccess = () => {
                req.result.onversionchange = () => {req.result.close();connection=null;};
                resolve(req.result);
            };
            req.onerror = () => reject(req.error);
        }).catch(error=>{connection=null;throw error;});
        return connection;
    }
    const request = req => new Promise((resolve,reject)=>{
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(req.error);
    });
    async function transaction(stores, mode, action) {
        const db=await database();
        const tx=db.transaction(stores,mode);
        const done=new Promise((resolve,reject)=>{
            tx.oncomplete=resolve;
            tx.onabort=()=>reject(tx.error || Error('QUEUE_STORAGE'));
        });
        try {
            const result=await action(...stores.map(name=>tx.objectStore(name)));
            await done;
            return result;
        } catch(error) {
            try {tx.abort();} catch {}
            await done.catch(()=>{});
            throw error;
        }
    }
    const read=(name,fn)=>transaction([name],'readonly',store=>request(fn(store)));
    const all=name=>read(name,s=>s.getAll());
    const get=id=>read('jobs',s=>s.get(id));
    const history=id=>read('history',s=>s.index('job').getAll(id));
    const settings=async()=> (await browser.storage.local.get('queueSettings')).queueSettings || {};
    const auto=(prefs,row)=>prefs[row.provider]?.[row.kind] ?? automatic.includes(row.kind);
    const wait=(prefs,provider)=>Math.min(86400,Math.max(1,Number(prefs[provider]?.delay)||5))*1000;
    async function digest(value) {
        const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)));
        return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
    }
    function later(a,b){return a && (!b || a.until>=b.until)?a:b;}
    async function block(provider) {
        const entry=later(memory.get(provider),await read('blocks',s=>s.get(provider)));
        if(entry?.until>Date.now())return entry;
    }
    async function suspend(provider,seconds,local=false) {
        const now=Date.now();
        if(!Number.isFinite(seconds)||seconds>(8640000000000000-now)/1000){seconds=60;local=true;}
        const item={provider,reason:'quota',local,until:now+Math.max(1,Math.ceil(seconds))*1000};
        memory.set(provider,later(memory.get(provider),item));
        return transaction(['blocks'],'readwrite',async store=>{
            const old=await request(store.get(provider));
            if(local && old?.local){
                item.delay=Math.min(86400,Math.max(seconds,(old.delay||60)*2));
                item.until=now+item.delay*1000;
            }
            const value=later(old,later(memory.get(provider),item));
            memory.set(provider,value);
            store.put(value);
            return value;
        });
    }
    function classify(status,error) {
        const code=String(error?.code||error?.message||'');
        if(status===429)return 'quota';
        if(status===401)return 'key';
        if(status===403||/PERMISSION/.test(code))return 'permission';
        if(status===408||error?.name==='AbortError'||/timeout/i.test(code))return 'timeout';
        if(status>=500)return 'server';
        if(/TIER|DISABLED|APPROVAL|POLICY/.test(code))return 'privacy';
        if(/CONTEXT|SOURCE|MISMATCH/.test(code))return 'source';
        if(error instanceof TypeError || /network|fetch/i.test(code))return 'network';
        return 'error';
    }
    function severity(reason){
        if(['privacy','manual','sender','links_disabled','transfer_approval','provider_disabled','disabled','policy'].includes(reason))return 'info';
        if(['key','invalid_key','unconfirmed'].includes(reason))return 'critical';
        return temporary.includes(reason)?'warning':'error';
    }
    function notify(){
        if(typeof ThundyQueueWorker!=='undefined')ThundyQueueWorker.changed();
        browser.runtime.sendMessage({queue:'changed'}).catch(()=>{});
    }
    async function record(source, reason, {status=0,sent=false,until=0,success=false,manual=false,expectedId}={}) {
        if(!source)return;
        const now=Date.now();
        if(success && !(await read('jobs',s=>s.index('source').getKey(source.source))))return;
        const result=await transaction(['jobs','history'],'readwrite',async(jobs,log)=>{
            const rows=await request(jobs.index('source').getAll(source.source));
            const existing=rows.find(row=>!row.finished);
            if(expectedId && existing?.id!==expectedId)return;
            if(success&&!existing)return;
            if(!success&&!sent&&existing?.reason===reason&&existing.status!=='running'&&(existing.next||0)>=until)return existing;
            if(existing?.reason==='unconfirmed'&&!success)return existing;
            const row=existing||{...source,id:crypto.randomUUID(),created:now,retries:0,risk:source.risk||'unknown'};
            if(source.risk&&source.risk!=='unknown')row.risk=source.risk;
            if(existing?.status==='running' && sent && !manual)row.retries++;
            if(manual)row.retries=0;
            if(!success){
                row.reason=reason;
                row.severity=severity(reason);
                row.status=temporary.includes(reason)?(row.retries>=3?'failed':'waiting'):'blocked';
                row.next=Math.max(until,now+(reason==='quota'&&until?0:60000*2**Math.min(row.retries,5)));
                if(row.status!=='waiting')delete row.next;
            }else{
                row.status='done';row.finished=now;delete row.next;
            }
            delete row.claim;
            jobs.put(row);
            log.add({job:row.id,time:now,reason:success?'done':reason,sent,status:sent?status:0});
            return row;
        });
        notify();
        return result;
    }
    async function remove(id,cutoff=Infinity){
        await transaction(['jobs','history'],'readwrite',async(jobs,log)=>{
            const row=await request(jobs.get(id));
            if(!row?.finished||row.finished>cutoff)return;
            const ids=await request(log.index('job').getAllKeys(id));
            for(const key of ids)log.delete(key);
            jobs.delete(id);
        });
    }
    async function clean(prefs){
        const keep=days.includes(prefs.days)?prefs.days:30;
        if(!keep)return;
        const cutoff=Date.now()-keep*86400000;
        const ids=await read('jobs',s=>s.index('finished').getAllKeys(IDBKeyRange.upperBound(cutoff)));
        for(const id of ids)await remove(id,cutoff);
    }
    async function claim(id,manual,prefs){
        return transaction(['jobs','blocks'],'readwrite',async(jobs,blocks)=>{
            const row=await request(jobs.get(id));
            if(!row||row.finished||row.status==='running'||row.reason==='unconfirmed')return;
            if(!manual&&(row.status!=='waiting'||!auto(prefs,row)||row.next>Date.now()))return;
            const active=await request(blocks.get(row.provider));
            if(active?.until>Date.now())return;
            row.status='running';row.claim=Date.now();
            jobs.put(row);
            return row;
        });
    }
    async function describe(ctx,provider,kind){
        if(!ctx?.messageId)return;
        const message=ctx.queueMessage||await browser.messages.get(ctx.messageId);
        const header=message.headerMessageId;
        const proof=await digest([header,message.date,message.author,message.size,message.folder?.accountId]);
        const refs=ctx.queueRefs?.some(Boolean)?ctx.queueRefs.filter(Boolean):['message'];
        const target=await digest(ctx.queueTarget||refs);
        const source=await digest([proof,provider,kind,target]);
        return {source,proof,header,messageId:message.id,provider,kind,target,refs,
            risk:ctx.queueRisk||'unknown',scope:ctx.queueScope||kind};
    }
    async function run(url,options,execute){
        const {provider,scope}=ThundyProviders.identify(url,options.method);
        const ctx=options.analysisContext;
        const kind=ctx?.queueKind==='report'||ctx?.scopeOverride==='report'?'report':['ip','domain'].includes(scope)||url.includes('/search/')?'search':scope;
        const source=options.keyTest?null:await describe(ctx,provider,kind);
        const state={provider,sent:false};
        return locks('send-'+provider,async()=>{
            const active=await block(provider);
            if(active)state.until=active.until;
            if(source && !active){
                const pending=(await read('jobs',s=>s.index('source').getAll(source.source))).find(row=>!row.finished);
                if(pending){
                    // Only the one-use transfer workflow can authorize a fresh file upload.
                    const reviewed=kind==='file' && ctx.freshUploadApproval===true && !ctx.queueRetry &&
                        typeof options.authorizeTransfer==='function';
                    if(pending.reason==='unconfirmed'&&transfers.includes(kind)&&!reviewed)throw Error('TRANSFER_APPROVAL_REQUIRED');
                    if(ctx.queueRetry && ctx.queueKindExpected===kind && (pending.id!==ctx.queueRetry||pending.status!=='running'))throw Error('QUEUE_STALE');
                    if(!ctx.queueManual && ctx.queueRetry && !auto(await settings(),pending))throw Error('QUEUE_POLICY');
                    if(!ctx.queueRetry && ctx.queueBackground && (pending.status!=='waiting'||
                        pending.next>Date.now()||!auto(await settings(),pending)))throw Error('QUEUE_PENDING');
                }else if(ctx.queueRetry && transfers.includes(kind)&&ctx.queueKindExpected===kind)throw Error('QUEUE_STALE');
            }
            let response, failure;
            try {
                response=await execute(state);
                return response;
            }catch(error){failure=error;throw error;}
            finally{
                const status=response?.status||state.status||0;
                const success=!failure&&(status>=200&&status<300||status===404&&['hash','report'].includes(kind));
                let reason=classify(status,failure);
                if(!success&&state.sent&&transfers.includes(kind)&&![400,401,403,429].includes(status))reason='unconfirmed';
                if(source && success && ctx.queueRetry && ctx.queueKindExpected===kind){
                    // The coordinator still needs to validate and save the report or receipt.
                    await transaction(['history'],'readwrite',log=>{
                        log.add({job:ctx.queueRetry,time:Date.now(),reason:'running',sent:state.sent,status});
                    });
                }else if(source && (!ctx?.signal?.aborted||reason==='unconfirmed'||status===429))await record(source,reason,{status,success,sent:state.sent,until:state.until,manual:ctx.queueManual});
                if(state.until)notify();
            }
        });
    }
    return {all,read,get,history,record,block,suspend,run,claim,remove,clean,settings,auto,wait,
        alarm,days,automatic,transfers,describe,digest,locks,notify,classify};
})();
