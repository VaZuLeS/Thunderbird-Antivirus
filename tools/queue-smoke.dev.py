"""Run a packaged queue smoke test in a disposable, offline Thunderbird profile."""
import json
import runpy
import socket
import subprocess
import sys
import tempfile
import os
from pathlib import Path

live = runpy.run_path(str(Path(__file__).with_name('thunderbird-live.dev.py')))
wait = live['wait_for']
binary, package = sys.argv[1:3]
with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as directory:
    profile = Path(directory)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    prefs = {
        'marionette.port': port, 'marionette.enabled': True, 'network.manage-offline-status': False,
        'app.update.enabled': False, 'mail.shell.checkDefaultClient': False,
        'mailnews.start_page.enabled': False, 'mail.provider.enabled': False,
        'extensions.update.enabled': False, 'datareporting.policy.dataSubmissionEnabled': False,
        'mail.accountmanager.accounts': 'account1', 'mail.account.account1.server': 'server1',
        'mail.accountmanager.localfoldersserver': 'server1', 'mail.server.server1.type': 'none',
        'mail.server.server1.hostname': 'Local Folders', 'mail.server.server1.userName': 'nobody',
        'mail.server.server1.directory-rel': '[ProfD]Mail/Local Folders'
    }
    (profile/'user.js').write_text(''.join(f'user_pref("{k}", {json.dumps(v)});\n' for k,v in prefs.items()))
    proc = subprocess.Popen([binary,'-headless','-no-remote','-profile',str(profile),'--marionette',
                             '--remote-allow-system-access','-offline'], env={**os.environ,"MOZ_REMOTE_ALLOW_SYSTEM_ACCESS":"1"}, stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    try:
        def connect():
            if proc.poll() is not None:
                raise RuntimeError('Test Thunderbird exited')
            try:
                return live['Marionette'](port)
            except OSError:
                return None
        m = wait(connect)
        session=m.command('WebDriver:NewSession', {'capabilities':{'alwaysMatch':{}}})
        m.command('Marionette:SetContext', {'value':'chrome'})
        assert m.js('return Services.io.offline;')
        print('Offline Thunderbird',m.js('return Services.appinfo.version;'),flush=True)
        print(m.command('Addon:Install',{'path':str(Path(package).resolve()),'temporary':True}),flush=True)
        current='window.gTabmail.currentTabInfo.browser'
        wait(lambda:m.js(f'return {current}?.currentURI.spec.includes("/onboarding.html");'))
        base=m.js(f'return {current}.currentURI.spec.split("onboarding.html")[0];')
        def tab(name):
            m.js('window.gTabmail.openTab("contentTab",{url:arguments[0]});',[base+name])
            wait(lambda:m.js(f'return {current}?.currentURI.spec.endsWith(arguments[0]);',[name]))
            wait(lambda:m.page('return document.readyState==="complete";'))
        tab('options.html')
        wait(lambda:m.page('return document.querySelectorAll("#queueSettings tbody tr").length===5;'))
        print('Options: 5 providers',flush=True)
        m.page('document.querySelector("#queueSettings select").value="14";document.querySelector("#queueSettings button").click();return true;')
        wait(lambda:m.page('return (async()=>{const b=(window.wrappedJSObject||window).browser;return (await b.storage.local.get("queueSettings")).queueSettings?.days===14;})();'))
        print('Retention saved',flush=True)
        m.page('document.querySelector("#queueOpen").click();return true;')
        wait(lambda:m.js(f'return {current}?.currentURI.spec.endsWith("/queue.html");'))
        wait(lambda:m.page('return document.querySelectorAll("#counts button").length===5;'))
        print('Queue: 5 counters, filters',m.page('return document.querySelectorAll("#filters select").length;'),flush=True)
        assert m.page('return (async()=>{const b=(window.wrappedJSObject||window).browser;return !!(await b.alarms.get("thundy-retry"));})();')
        print('Alarm active',flush=True)
        tab('popup.html')
        wait(lambda:m.page('return !!document.querySelector("#queueOpen");'))
        m.page('document.querySelector("#queueOpen").click();return true;')
        wait(lambda:m.js(f'return {current}?.currentURI.spec.endsWith("/queue.html");'))
        assert m.js('return window.gTabmail.tabInfo.filter(t=>t.browser?.currentURI.spec.endsWith("/queue.html")).length;')==1
        print('Popup reused existing queue tab',flush=True)
        m.js('window.gTabmail.switchToTab(0);return true;')
        wait(lambda:m.js('return !!window.document.querySelector("button[extension=\\"thundy-av@bludau-it-services.de\\"]");'))
        m.js('window.document.querySelector("button[extension]").click();return true;')
        wait(lambda:m.js(f'return {current}?.currentURI.spec.endsWith("/queue.html");'))
        print('Toolbar reopened queue',flush=True)
    finally:
        if proc.poll() is None:
            proc.terminate()
            proc.wait(timeout=15)
