
"""Windows-only offline journal smoke test using an isolated Thunderbird profile."""
import json
import os
from pathlib import Path
import runpy
import socket
import subprocess
import tempfile

live = runpy.run_path(str(Path(__file__).with_name('thunderbird-live.dev.py')))
wait = live['wait_for']
root = Path(__file__).resolve().parents[1]
client = Path(r'C:\Program Files\Mozilla Thunderbird\thunderbird.exe')
addon, = (root / 'build').glob('*.zip')


def check(profile, first):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    prefs = {
        'marionette.enabled': True, 'marionette.port': port,
        'mail.shell.checkDefaultClient': False, 'mailnews.start_page.enabled': False,
        'mail.provider.enabled': False, 'network.manage-offline-status': False,
        'extensions.update.enabled': False, 'app.update.auto': False,
        'datareporting.policy.dataSubmissionEnabled': False,
        'mail.accountmanager.accounts': 'account1',
        'mail.accountmanager.localfoldersserver': 'server1',
        'mail.account.account1.server': 'server1',
        'mail.server.server1.hostname': 'Local Folders', 'mail.server.server1.type': 'none',
        'mail.server.server1.userName': 'nobody', 'mail.server.server1.name': 'Local Folders',
        'mail.server.server1.directory-rel': '[ProfD]Mail/Local Folders',
    }
    (profile / 'user.js').write_text('\n'.join('user_pref(%s, %s);' % (json.dumps(k), json.dumps(v))
                                                for k,v in prefs.items()), encoding='utf8')
    startup = subprocess.STARTUPINFO()
    startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startup.wShowWindow = subprocess.SW_HIDE
    tb = subprocess.Popen([str(client), '--no-remote', '--profile', str(profile), '--marionette',
                           '--remote-allow-system-access', '-offline'], startupinfo=startup,
                          env={**os.environ,'MOZ_REMOTE_ALLOW_SYSTEM_ACCESS':'1'},
                          cwd=profile, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    m = None
    try:
        def connect():
            if tb.poll() is not None:
                raise RuntimeError('Test client exited')
            try:
                return live['Marionette'](port)
            except (ConnectionRefusedError, socket.timeout):
                return None

        m = wait(connect, 35)
        m.command('WebDriver:NewSession', {'capabilities': {'alwaysMatch': {}}})
        m.command('Marionette:SetContext', {'value':'chrome'})
        assert m.js('return Services.io.offline;')
        print('Thunderbird',m.js('return Services.appinfo.version;'),'offline', flush=True)
        if first:
            xpi = profile / 'test.xpi'
            xpi.write_bytes(addon.read_bytes())
            m.command('Addon:Install',{'path':str(xpi),'temporary':False})
            wait(lambda: m.js('return window.gTabmail.currentTabInfo.browser?.currentURI.spec.includes("/onboarding.html");'))
            mail = profile / 'sample.eml'
            mail.write_bytes(b'From: Test <test@example.invalid>\r\nTo: Local <local@example.invalid>\r\n'
                             b'Message-ID: <journal-fixture@example.invalid>\r\nSubject: Journal fixture\r\n'
                             b'Content-Type: text/plain\r\n\r\nSynthetic message.\r\n')
            m.js('''const {MailServices}=ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
                const root=MailServices.accounts.localFoldersServer.rootFolder;
                root.createSubfolder("Journal",null);
                const file=Cc["@mozilla.org/file/local;1"].createInstance(Ci.nsIFile);
                file.initWithPath(arguments[0]);
                MailServices.copy.copyFileMessage(file,root.getChildNamed("Journal"),null,false,0,"",null,null);''',[str(mail)])
        state = wait(lambda: live['addon_state'](m))
        assert state['active'],state
        base = wait(lambda:m.js('return WebExtensionPolicy.getByID(arguments[0])?.getURL("/") || null;', [live['ADDON_ID']]))
        live['open_page'](m,base+'options.html')
        query = '''return (async()=>{
            const b=window.wrappedJSObject.browser;
            const matches=await b.messages.query({subject:"Journal fixture"});
            return matches.messages[0]?.id || null;
        })();'''
        message = wait(lambda:m.page(query))
        result = m.page('''return (async()=>{
            const b=window.wrappedJSObject.browser, page=await b.runtime.getBackgroundPage();
            const bg=page.wrappedJSObject||page;
            const msg=await b.messages.get(arguments[0]);
            const raw=await bg.getMessageAnalysisContext(msg),ctx=raw.wrappedJSObject||raw;
            if (!ctx.journal) return {error:'missing journal'};
            if (arguments[1]) {
                for (const provider of ['urlscan','hybridanalysis']) {
                    const failed=provider==='hybridanalysis';
                    ctx.event({provider,scope:'url',phase:'start'});
                    ctx.event({provider,scope:'url',phase:'finish',responded:true,
                        state:failed?'failed':'checked',verdict:failed?'unknown':'malicious',
                        httpStatus:failed?429:200,errorCode:failed?'rate_limited':null});
                }
                await ctx.flush();
            }
            const list=await ctx.journal.history(null,0);
            if (list.runs.length!==1) return {count:list.runs.length};
            const data=await ctx.journal.history(list.runs[0].id,0);
            return {count:data.count,failed:data.results.hybridanalysis.errorCode,
                    verdict:data.results.urlscan.verdict,paused:list.paused};
        })();''',[message,first])
        print('Initial' if first else 'Restart',result,flush=True)
        assert result == {'count':4,'failed':'rate_limited','verdict':'malicious','paused':False},result
        m.page("document.getElementById('journalRefresh').click();")
        wait(lambda:m.page("return document.getElementById('journalRuns').options.length===1;"))
        print('Options list verified', flush=True)
        options = 'window.gTabmail.tabInfo.find(t=>t.browser?.currentURI.spec.endsWith("/options.html")).browser'
        m.js('''const {MailServices}=ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
            const {MailUtils}=ChromeUtils.importESModule("resource:///modules/MailUtils.sys.mjs");
            const folder=MailServices.accounts.localFoldersServer.rootFolder.getChildNamed("Journal");
            Services.prefs.setIntPref("mail.openMessageBehavior",2);
            MailUtils.displayMessage(Array.from(folder.messages)[0]);''')
        wait(lambda:m.js('return window.gTabmail.currentTabInfo.mode.name==="mailMessageTab";'))
        wait(lambda:m.page('''return (async()=>{
            const b=window.wrappedJSObject.browser;
            const [tab]=await b.tabs.query({active:true,currentWindow:true});
            return (await b.messageDisplay.getDisplayedMessages(tab.id)).messages[0]?.id===arguments[0];
        })();''',[message],browser=options))
        m.page('''const b=window.wrappedJSObject.browser;
            return b.tabs.create({url:b.runtime.getURL("popup.html"),active:false}).then(t=>t.id);''',browser=options)
        popup = 'window.gTabmail.tabInfo.find(t=>t.browser?.currentURI.spec.endsWith("/popup.html"))?.browser'
        wait(lambda:m.page('''return !!document.getElementById("thundy-analysis-status")?.shadowRoot
            ?.querySelector('[data-key="journal-history"]');''',browser=popup))
        live['expert_view'](m,popup)
        m.page('''document.getElementById("thundy-analysis-status").shadowRoot
            .querySelector('[data-key="journal-history"] summary').click();''',browser=popup)
        wait(lambda:m.page('''const panel=document.getElementById("thundy-analysis-status").shadowRoot
            .querySelector('[data-key="journal-history"]');
            return panel.open && panel.querySelectorAll('pre').length===4 &&
                panel.textContent.includes('rate_limited') && panel.textContent.includes('malicious');''',browser=popup))
        print('Popup controls and historical outcomes verified',flush=True)
    finally:
        if m:
            try:
                m.command('Marionette:Quit',{'flags':['eForceQuit']})
            except (OSError,RuntimeError):
                pass
            m.socket.close()
        try:
            tb.wait(timeout=12)
        except subprocess.TimeoutExpired:
            tb.terminate()
            tb.wait(timeout=15)


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='thundy-journal-') as name:
        profile = Path(name)
        (profile / 'Mail/Local Folders').mkdir(parents=True)
        check(profile,True)
        check(profile,False)
