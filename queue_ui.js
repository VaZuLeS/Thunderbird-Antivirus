/* Queue tab and protected options panel. Only render text nodes for scanner data. */
(()=>{
    const q=ThundyQueue;
    const providers=ThundyProviders.registry;
    const byId=id=>document.getElementById(id);
    const de=()=>ThundyI18n.language().startsWith('de');
    const words={
        reviewed:'Als geprüft abschließen|Close as reviewed',reviewConfirm:'Übermittlung geprüft? Der Vorgang wird ohne erneuten Versand abgeschlossen.|Reviewed the submission? This will close the item without resending.',waiting:'Wartend|Waiting',running:'In Prüfung|Running',blocked:'Blockiert|Blocked',failed:'Fehlgeschlagen|Failed',done:'Erledigt|Done',
        status:'Status|Status',reason:'Grund|Reason',risk:'Bedrohung|Threat',severity:'Fehlerstufe|Severity',kind:'Vorgang|Operation',
        created:'Erste Zurückstellung|First deferred',provider:'Anbieter|Provider',next:'Frühestens|Earliest retry',source:'Quelle nicht verfügbar|Source unavailable',
        all:'Alle|All',today:'Heute|Today',yesterday:'Gestern|Yesterday',both:'Gestern + heute|Yesterday + today',
        week:'Letzte 7 Tage|Last 7 days',month:'Letzte 30 Tage|Last 30 days',range:'Zeitraum|Date range',from:'Von|From',to:'Bis|To',
        quota:'Kontingent erreicht|Quota exceeded',network:'Netzwerkfehler|Network error',timeout:'Zeitüberschreitung|Timeout',
        permission:'Berechtigung fehlt|Permission required',error:'Fehler|Error',key:'API-Schlüssel ungültig|Invalid API key',
        privacy:'Freigabe prüfen|Review consent',server:'Serverfehler|Server error',busy:'Prüfung läuft bereits|Already checking',
        unconfirmed:'Übermittlung unklar – Bericht prüfen|Delivery uncertain – review report',
        transfer_approval:'Übermittlung freigeben|Approve transfer',policy:'Datenschutzstufe|Privacy tier',disabled:'Einwilligung fehlt|Consent required',
        links_disabled:'Linkprüfung deaktiviert|Link checks disabled',manual:'Manuell|Manual',sender:'Absender nicht freigegeben|Sender not approved',
        provider_disabled:'Anbieter deaktiviert|Provider disabled',unconfigured:'API-Schlüssel fehlt|Missing API key',
        info:'Hinweis|Information',warning:'Warnung|Warning',critical:'Kritisch|Critical',unknown:'Unbekannt|Unknown',clean:'Unbedenklich|Clean',
        low:'Niedrig|Low',medium:'Mittel|Medium',high:'Hoch|High',hash:'Hash|Hash',search:'Suche|Search',url:'URL senden|Submit URL',file:'Datei senden|Upload file',report:'Bericht|Report',
        reset:'Zurücksetzen|Reset',history:'Verlauf|History',retry:'Erneut prüfen|Retry',remove:'Löschen|Delete',open:'Nachricht öffnen|Open message',
        local:'Lokal|Local',empty:'Keine passenden Prüfungen|No matching checks',failure:'Vorgang nicht möglich. Quelle, Berechtigungen und Sperrfrist prüfen.|Action unavailable. Check source, permissions and cooldown.',
        previous:'Zurück|Previous',more:'Weiter|Next',delay:'Abstand (s)|Interval (s)',days:'Aufbewahrung in Tagen|Retention in days',forever:'Unbegrenzt|Unlimited',
        save:'Speichern|Save',saved:'Gespeichert|Saved',settings:'Automatische Wiederaufnahme|Automatic retries',
        help:'Häkchen erlauben automatische Wiederholungen bereits freigegebener Vorgänge. Ohne Häkchen ist eine manuelle Freigabe nötig. Der Abstand gilt zwischen Wiederholungen je Anbieter.|Check to automatically retry previously authorized operations. Unchecked operations require manual approval. The interval applies between retries per provider.',
        confirm:'Erneut an diesen Anbieter übermitteln?|Resend to this provider?',deleteConfirm:'Eintrag mit Verlauf löschen?|Delete entry and history?',
        unavailable:'Warteschlange nicht verfügbar. Lokalen Speicher prüfen.|Queue unavailable. Check local storage.'
    };
    const queueText=k=>providers[k]?.name||words[k]?.split('|')[de()?0:1]||k;
    function element(tag,text){
        const el=document.createElement(tag);
        if(text!=null)el.textContent=text;
        return el;
    }
    const notice=key=>{byId('notice').textContent=queueText(key);};
    function button(key,handler){
        const el=element('button',queueText(key));
        el.type='button';
        el.onclick=async()=>{
            el.disabled=true;
            try{await handler();}catch{notice('failure');}finally{el.disabled=false;}
        };
        return el;
    }
    function select(values){
        const el=element('select');
        for(const k of values)el.add(new Option(queueText(k),k));
        return el;
    }
    function label(key,control){
        const el=element('label',queueText(key)+' ');
        el.append(control);return el;
    }
    const kinds=['report','hash','search','url','file'];
    async function options(){
        const root=byId('queueSettings'),prefs=await q.settings();
        const table=element('table'),head=table.createTHead().insertRow(),fields={};
        for(const key of ['provider',...kinds,'delay'])head.append(element('th',queueText(key)));
        const body=table.createTBody();
        for(const [provider,config] of Object.entries(providers)){
            const row=body.insertRow(),controls=fields[provider]={};
            row.append(element('th',config.name));
            for(const kind of [...kinds,'delay']){
                const cell=row.insertCell();
                cell.dataset.label=queueText(kind);
                if(kind!=='delay'&&!(kind in config.capabilities)&&!(kind==='search'&&('domain' in config.capabilities||'ip' in config.capabilities||provider==='urlscan'))){cell.textContent='—';continue;}
                const input=controls[kind]=element('input');
                input.setAttribute('aria-label',config.name+' · '+queueText(kind));
                if(kind==='delay'){
                    input.type='number';input.min=1;input.max=86400;input.required=true;
                    input.value=q.wait(prefs,provider)/1000;
                }else{input.type='checkbox';input.checked=q.auto(prefs,{provider,kind});}
                cell.append(input);
            }
        }
        const days=select(q.days.map(n=>n?String(n):'forever'));
        days.value=prefs.days===0?'forever':String(prefs.days||30);
        const save=button('save',async()=>{
            const queueSettings={days:Number(days.value)||0};
            for(const [provider,controls] of Object.entries(fields)){
                if(!controls.delay.reportValidity())return;
                queueSettings[provider]=Object.fromEntries(Object.entries(controls).map(([k,c])=>[k,k==='delay'?c.valueAsNumber:c.checked]));
            }
            await ThundySettings.set({queueSettings});
            notice('saved');
        });
        const status=element('output');status.id='notice';
        root.replaceChildren(element('legend',queueText('settings')),element('p',queueText('help')),table,label('days',days),save,status);
    }
    const statuses=['waiting','running','blocked','failed','done'];
    const filters={},size=40;
    const date=ms=>ms?new Date(ms).toLocaleString(): '—';
    const day=(now,delta)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+delta).getTime();
    let rows=[],blocks=[],prefs={},page=0,expanded,version=0;
    function visible(row,now){
        for(const [key,field] of Object.entries(filters)){
            if(!['created','from','to','status'].includes(key)&&field.value!=='all'&&field.value!==row[key])return false;
        }
        const period=filters.created.value;
        if(period==='range'){
            const from=filters.from.value,to=filters.to.value;
            return (!from||row.created>=new Date(from+'T00:00:00').getTime())&&(!to||row.created<day(new Date(to+'T00:00:00'),1));
        }
        const offset={today:0,yesterday:-1,both:-1,week:-6,month:-29}[period];
        return offset==null||row.created>=day(now,offset)&&row.created<day(now,period==='yesterday'?0:1);
    }
    async function action(row,queue){
        if(queue==='retry'&&q.transfers.includes(row.kind)){
            const target=await browser.runtime.sendMessage({queue:'preview',id:row.id});
            if(!target)return notice('failure');
            if(!confirm(queueText(row.kind)+' · '+queueText(row.provider)+'\n'+target+'\n'+queueText('confirm')))return;
        }
        if(queue==='reviewed'&&!confirm(queueText('reviewConfirm')))return;
        if(queue==='remove'&&!confirm(queueText('deleteConfirm')))return;
        if(!await browser.runtime.sendMessage({queue,id:row.id}))notice('failure');
        await refresh();
    }
    function details(row,locked){
        const el=element('details'),body=element('div');
        el.append(element('summary',queueText('history')),body);
        el.ontoggle=async()=>{
            if(!el.open){if(expanded===row.id)expanded=null;return;}
            expanded=row.id;
            const actions=element('div');actions.className='q-actions';
            actions.append(button('open',()=>action(row,'source')));
            if(row.finished)actions.append(button('remove',()=>action(row,'remove')));
            else if(row.reason==='unconfirmed')actions.append(button('reviewed',()=>action(row,'reviewed')));
            else if(!row.precondition&&row.status!=='running'){
                const retry=button('retry',()=>action(row,'retry'));retry.disabled=!!locked;actions.append(retry);
            }
            body.replaceChildren(actions);
            for(const entry of (await q.history(row.id)).reverse())
                body.append(element('p',[date(entry.time),queueText(entry.reason),entry.sent?entry.status||'API':queueText('local')].join(' · ')));
        };
        el.open=expanded===row.id;
        return el;
    }
    function render(){
        const now=new Date();
        const locks=blocks.filter(b=>b.until>now);
        byId('locks').replaceChildren(...locks.map(b=>element('p',queueText(b.provider)+' · '+queueText('quota')+' · '+queueText('next')+' '+date(b.until)+(b.local?' ('+queueText('local')+')':''))));
        for(const key of ['from','to'])filters[key].parentElement.hidden=filters.created.value!=='range';
        const found=rows.filter(row=>visible(row,now));
        const status=filters.status;
        byId('counts').replaceChildren(...statuses.map(k=>{
            const btn=button(k,()=>{status.value=status.value===k?'all':k;page=0;render();});
            btn.setAttribute('aria-pressed',status.value===k);
            btn.append(element('b',found.filter(r=>r.status===k).length));
            return btn;
        }));
        const matches=found.filter(row=>status.value==='all'||row.status===status.value);
        page=Math.min(page,Math.max(0,Math.ceil(matches.length/size)-1));
        const table=element('table'),head=table.createTHead().insertRow();
        for(const k of ['created','provider','kind','status','reason','severity','risk','next','history'])head.append(element('th',queueText(k)));
        const body=table.createTBody();
        for(const row of matches.slice(page*size,(page+1)*size)){
            const tr=body.insertRow(),lock=locks.find(b=>b.provider===row.provider);
            tr.insertCell().textContent=date(row.created);
            const provider=tr.insertCell();provider.append(element('strong',queueText(row.provider)),element('br'),element('small','#'+row.messageId+' · '+row.refs.join(', ').slice(0,35)));
            for(const k of ['kind','status','reason','severity','risk'])tr.insertCell().textContent=queueText(row[k]);
            if(row.status==='waiting'&&!q.auto(prefs,row))tr.cells[3].append(element('br'),element('small',queueText('manual')));
            tr.insertCell().textContent=row.finished?'—':date(Math.max(lock?.until||0,row.next||0));
            tr.insertCell().append(details(row,lock));
        }
        byId('list').replaceChildren(matches.length?table:element('p',queueText('empty')));
        const prev=button('previous',()=>{page--;render();}),next=button('more',()=>{page++;render();});
        prev.disabled=!page;next.disabled=(page+1)*size>=matches.length;
        byId('paging').replaceChildren(prev,element('span',(page+1)+' / '+Math.max(1,Math.ceil(matches.length/size))+' · '+matches.length),next);
    }
    async function refresh(){
        const token=++version;
        const data=await Promise.all([q.all('jobs'),q.all('blocks'),q.settings()]);
        if(token!==version)return;
        [rows,blocks,prefs]=data;rows.sort((a,b)=>b.created-a.created);
        const reason=filters.reason,old=reason.value;
        reason.replaceChildren(...select(['all',...new Set(rows.map(r=>r.reason))]).options);
        if(rows.some(r=>r.reason===old))reason.value=old;
        render();
    }
    async function init(){
        await ThundyI18n.ready;
        if(byId('queueSettings'))return options();
        const group=byId('filters');
        const choices={created:['today','yesterday','both','week','month','range'],from:null,to:null,provider:Object.keys(providers),kind:kinds,status:statuses,reason:[],severity:['info','warning','error','critical'],risk:['unknown','clean','low','medium','high','critical']};
        for(const [key,values] of Object.entries(choices)){
            const field=filters[key]=values?select(['all',...values]):element('input');
            if(!values)field.type='date';
            field.onchange=()=>{page=0;render();};
            group.append(label(key,field));
        }
        group.append(button('reset',()=>{for(const field of Object.values(filters))field.value=field.type==='date'?'':'all';page=0;render();}));
        browser.runtime.onMessage.addListener(msg=>{if(msg.queue==='changed')refresh().catch(()=>notice('unavailable'));});
        window.addEventListener('focus',()=>refresh().catch(()=>notice('unavailable')));
        setInterval(()=>{if(!document.hidden&&!expanded)render();},30000);
        await refresh();
    }
    init().catch(()=>{if(byId('notice'))notice('unavailable');});
})();
