
// Run with node tools/journal.dev.cjs after installing Playwright Chromium.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');

async function main() {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.route('**/*', route => route.fulfill({contentType:'text/html',body:'<body></body>'}));
        await page.goto('https://journal.invalid/');
        const source = fs.readFileSync('db.js','utf8');
        await page.addScriptTag({content:source});
        const stored = await page.evaluate(async () => {
            await ThundyJournal.manage({limit:1});
            await Promise.all(['first','second'].map((id,i)=>ThundyJournal.append('a',id,{at:i})));
            await ThundyJournal.append('b','other',{at:3});
            const full = await ThundyJournal.append('a','second',{at:4,text:'X'.repeat(1048576)});
            const paused = await ThundyJournal.append('a','first',{at:5});
            return {full,paused};
        });
        assert.deepEqual(stored,{full:false,paused:false});
        await page.reload();
        await page.addScriptTag({content:source});
        const state = await page.evaluate(async () => {
            const saved = await ThundyJournal.list('a');
            const missing = await ThundyJournal.read('a','other',0);
            await ThundyJournal.manage({remove:'second'});
            const resumed = await ThundyJournal.append('a','first',{at:6});
            const page = await ThundyJournal.read('a','first',1);
            const left = await ThundyJournal.list();
            await ThundyJournal.manage({clear:true});
            return {saved,missing,resumed,page,left,empty:await ThundyJournal.list()};
        });
        assert.equal(state.saved.paused,true);
        assert.deepEqual(state.saved.runs.map(r=>r.id),['second','first']);
        assert.equal(state.missing,null);
        assert.equal(state.resumed,true);
        assert.deepEqual(state.page.rows,[{at:6}]);
        assert.equal(state.page.gap,true);
        assert.equal(state.left.runs.length,2);
        assert.equal(state.empty.bytes,0);
        assert.equal(state.empty.runs.length,0);
        // Exercise the real event projection, background journal and popup renderer
        // using a synthetic file and a local message channel.
        const bg = fs.readFileSync('background.js','utf8');
        for (const file of ['provider_results.js','api_diagnostics.js','analysis_status.js']) {
            await page.addScriptTag({content:fs.readFileSync(file,'utf8')});
        }
        await page.addScriptTag({content:bg.slice(bg.indexOf('let journalGeneration = 0;'))});
        const catalog = JSON.parse(fs.readFileSync('_locales/de/messages.json','utf8'));
        const labels = Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v.message]));
        await page.evaluate(async labels => {
            window.get_sha256_hash = async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.');
            window.browser = {messages:{getRaw:async id=>new Blob(['mail '+id])}};
            const journal = createMessageJournal({id:1},()=>{});
            const run = crypto.randomUUID();
            journal.record({provider:'urlscan',phase:'queue',method:'GET',endpoint:'/api/v1/result'},run);
            journal.record({provider:'urlscan',phase:'parse',response:ThundyApiDiagnostics.journal({uuid:'secret',verdict:'malicious',url:'https://secret'})},run);
            journal.record({provider:'urlscan',phase:'finish',verdict:'malicious',state:'checked'},run);
            journal.record({provider:'hybridanalysis',phase:'finish',httpStatus:429,errorCode:'rate_limited',state:'failed'},run);
            const other = createMessageJournal({id:2},()=>{});
            await journal.history();
            if ((await other.history()).runs.length) throw Error('Cross-message disclosure');
            const reopened = createMessageJournal({id:1},()=>{});
            browser.runtime = {sendMessage:async req=>reopened.history(req.run,req.offset)};
            ThundyAnalysis.render({messageId:1,contextToken:'test',local:{state:'checked'},rows:[],
                displayPreferences:{view:'expert'},journal:reopened.snapshot()},ThundyAnalysis.labels(key=>labels[key]));
        },labels);
        const history = page.locator('[data-key="journal-history"]');
        await history.locator(':scope > summary').click({timeout:4000});
        await history.getByText('HTTP 429',{exact:false}).first().waitFor({timeout:4000});
        const historyText = await history.textContent();
        assert.match(historyText,/MALICIOUS/);
        assert.match(historyText,/GET.*api\/v1\/result/);
        assert.doesNotMatch(historyText,/secret/);
        console.log('Journal persistence, isolation, redaction, quota, gap, resume, deletion and popup replay passed.');
    } finally { await browser.close(); }
}
main().catch(error=>{ console.error(error); process.exitCode = 1; });
