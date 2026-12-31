/* Background owns scheduling and source resolution. Only extension pages can
 * request a retry. The caller supplies an opaque job ID, never a URL or file. */
const ThundyQueueWorker=(()=>{
    const q=ThundyQueue;
    const active=new Set(), after=new Map();
    const page=browser.runtime.getURL('queue.html');
    let ready, revision=0;
    async function open(){
        return q.locks('open',async()=>{
            const tab=(await browser.tabs.query({})).find(t=>t.url===page);
            if(!tab)return browser.tabs.create({url:page});
            await browser.tabs.update(tab.id,{active:true});
            if(tab.windowId!=null)await browser.windows.update(tab.windowId,{focused:true});
        });
    }
    function storageFailure(){
        browser.action.setBadgeText({text:'!'}).catch(()=>{});
        browser.action.setTitle({title:'Thundy · IndexedDB ⚠'}).catch(()=>{});
        browser.alarms.create(q.alarm,{when:Date.now()+60000});
    }
    async function preconditions(message,providers){
        for(const [provider,plan] of Object.entries(providers)){
            for(const check of plan.checks){
                if(!check.resourceAvailable)continue;
                const kind=['domain','ip'].includes(check.kind)?'search':check.kind;
                const source=await q.describe({messageId:message.id,queueMessage:message,queueTarget:['policy',check.kind]},provider,kind);
                source.precondition=true;
                if(check.reason)await q.record(source,check.reason);
                else if((await q.read('jobs',s=>s.index('source').getAll(source.source))).some(r=>!r.finished))
                    await q.record(source,'done',{success:true});
            }
        }
    }
    async function resolve(row){
        const matches=async message=>message && row.proof===await q.digest([message.headerMessageId,message.date,message.author,message.size,message.folder?.accountId]);
        const original=await browser.messages.get(row.messageId).catch(()=>null);
        if(await matches(original))return original;
        if(row.header){
            const result=await browser.messages.query({headerMessageId:row.header});
            if(result.messages.length===1 && !result.id && await matches(result.messages[0]))return result.messages[0];
        }
        throw Error('QUEUE_SOURCE');
    }
    async function upload(row,message,manual){
        const part=row.refs[0].slice(11);
        const file=await browser.messages.getAttachmentFile(message.id,part);
        if(!file||file.size>25*1024*1024)throw Error('QUEUE_SOURCE');
        const hash=await get_sha256_hash(await file.arrayBuffer());
        if(await q.digest([row.refs[0],hash])!==row.target)throw Error('QUEUE_SOURCE');
        const authorize=body=>async(address,options)=>{
            const prefs=await q.settings();
            const settings=await browser.storage.local.get(['apikey','externalAnalysisConsent','scanMode','alwaysManual','scanningEnabledSenders']);
            if(!manual&&(!q.auto(prefs,row)||ThundyScans.commonReason(settings,message,false))||
                options.body!==body||address!==transferEndpoints.hybridanalysis.attachment||
                !settings.apikey||new Headers(options.headers).get('api-key')!==settings.apikey)
                throw Error('QUEUE_POLICY');
            const fresh=await browser.messages.getAttachmentFile(message.id,part);
            if(fresh.size!==file.size||await get_sha256_hash(await fresh.arrayBuffer())!==hash)throw Error('QUEUE_SOURCE');
        };
        return handleManualUpload(message.id,part,file.name,hash,resolveMessageStorageKey(message),authorize,{queueRetry:row.id,queueKindExpected:row.kind,queueManual:manual});
    }
    async function resume(row,manual){
        const message=await resolve(row);
        if(row.kind==='file')return upload(row,message,manual);
        if(row.precondition)throw Error('QUEUE_POLICY');
        const result=await ThundyScans.start(message,{manual,retry:row,retryManual:manual,refresh:row.kind==='report'});
        if(result.attached||result.state==='deferred')throw Error('QUEUE_BUSY');
        await ThundyScans.settled(message.id);
        const summary=ThundyScans.get(message.id);
        if(summary?.id!==result.id)throw Error('QUEUE_SOURCE');
        if(summary.state==='pending'&&row.kind==='report')throw Error('QUEUE_PENDING');
        if(summary.state!=='completed'&&!(row.kind==='url'&&summary.state==='pending'))throw Error('QUEUE_SOURCE');
    }
    async function retry(id,manual=false){
        await ready;
        const item=await q.get(id);
        if(!item||item.precondition||active.has(item.provider)||Date.now()<(after.get(item.provider)||0))return false;
        active.add(item.provider);
        try{
            const prefs=await q.settings();
            const row=await q.claim(id,manual,prefs);
            if(!row)return false;
            q.notify();
            let failure;
            try{await resume(row,manual);}catch(error){failure=error;}
            const current=await q.get(id);
            if(current?.status==='running'){
                const pending=failure?.message==='QUEUE_PENDING';
                const reason=pending?'timeout':failure?.message==='QUEUE_BUSY'?'busy':failure?.message==='QUEUE_SOURCE'?'source':'privacy';
                await q.record(row,reason,{expectedId:id,success:!failure,manual,sent:pending});
            }
            after.set(row.provider,Date.now()+q.wait(prefs,row.provider));
            return true;
        }finally{
            active.delete(item.provider);
            schedule().catch(storageFailure);
        }
    }
    async function schedule(dispatch=false){
        const turn=++revision;
        const [prefs,jobs,blocks]=await Promise.all([q.settings(),q.all('jobs'),q.all('blocks')]);
        if(turn!==revision)return;
        const limits=new Map(blocks.map(b=>[b.provider,b.until]));
        let next=Date.now()+3600000;
        const selected=new Set();
        for(const row of jobs.sort((a,b)=>a.created-b.created)){
            if(row.status!=='waiting'||!q.auto(prefs,row)||active.has(row.provider))continue;
            const when=Math.max(row.next||0,limits.get(row.provider)||0,after.get(row.provider)||0);
            if(dispatch&&when<=Date.now()){
                if(!selected.has(row.provider)){
                    selected.add(row.provider);
                    retry(row.id).catch(storageFailure);
                }
            }else next=Math.min(next,when);
        }
        await browser.alarms.create(q.alarm,{when:Math.max(Date.now()+1000,next)});
    }
    async function startup(){
        await q.clean(await q.settings());
        for(const row of await q.all('jobs')){
            if(row.status==='running')await q.record(row,q.transfers.includes(row.kind)?'unconfirmed':'busy',{expectedId:row.id});
        }
        await schedule();
    }
    browser.action.onClicked.addListener(()=>open().catch(storageFailure));
    browser.alarms.onAlarm.addListener(a=>{
        if(a.name===q.alarm)ready.then(async()=>{
            await q.clean(await q.settings());
            await schedule(true);
        }).catch(()=>{ready=startup();ready.catch(storageFailure);});
    });
    browser.storage.onChanged.addListener(changes=>{
        if(changes.queueSettings)q.clean(changes.queueSettings.newValue||{}).then(()=>schedule()).catch(storageFailure);
    });
    browser.runtime.onMessage.addListener((msg,sender)=>{
        if(sender.id!==browser.runtime.id||!msg?.queue)return false;
        if(msg.queue==='changed'){schedule().catch(storageFailure);return false;}
        if(!sender.url?.startsWith(browser.runtime.getURL('')))return false;
        if(msg.queue==='open')return open().then(()=>true);
        if(sender.url!==page)return false;
        if(msg.queue==='retry')return retry(msg.id,true);
        if(msg.queue==='reviewed')return q.get(msg.id).then(async row=>{
            if(row?.reason!=='unconfirmed'||row.finished)return false;
            await q.record(row,'done',{success:true,expectedId:row.id});
            return true;
        });
        if(msg.queue==='remove')return q.remove(msg.id).then(()=>true);
        if(msg.queue==='preview')return q.get(msg.id).then(async row=>{
            const message=await resolve(row);
            if(row.kind==='file'){
                const part=row.refs[0].slice(11);
                const attachment=(await browser.messages.listAttachments(message.id)).find(a=>a.partName===part);
                return attachment?.name;
            }
            if(row.kind==='url'){
                for(const url of messageUrlInventory(await getAnalysisFull(message.id))){
                    if(await q.digest([canonicalHttpUrl(url)])===row.target)return url;
                }
            }
        });
        if(msg.queue==='source')return q.get(msg.id).then(resolve).then(message=>browser.messageDisplay.open({messageId:message.id}));
        return false;
    });
    ready=startup();
    ready.catch(storageFailure);
    let timer;
    function changed(){
        clearTimeout(timer);
        timer=setTimeout(()=>schedule().catch(storageFailure),100);
    }
    return {preconditions,changed};
})();
