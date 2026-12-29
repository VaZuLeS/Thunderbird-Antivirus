"""Native IMAP lifecycle research; privileged mutations are not extension rights."""
from email.parser import BytesParser
from email.policy import default
import hashlib
import imaplib
import json
from pathlib import Path
import runpy
from tempfile import TemporaryDirectory
import time

NAMES = ['ThundyLifecycleSource', 'ThundyLifecycleCopy', 'ThundyLifecycleMoved']
IDENTICAL_FOLDERS = ['ThundyIdenticalSource', 'ThundyIdenticalMoved']
SUBJECT = 'Thundy IMAP identity lifecycle'


def server_occurrences(state, folders):
    """Read the real mailbox generations and UIDs independently of Thunderbird."""
    client = imaplib.IMAP4(state['host'], state['port'], timeout=10)
    try:
        client.login('fixture', 'synthetic-fixture')
        counts = {}
        for folder in folders:
            assert client.select(folder, readonly=True)[0] == 'OK'
            _, validity = client.response('UIDVALIDITY')
            status, rows = client.uid('SEARCH', None, 'ALL')
            assert status == 'OK' and validity[0].isdigit(), (status, validity)
            counts[folder] = {'uidValidity': int(validity[0]), 'uids': sorted(map(int, rows[0].split()))}
        return counts
    finally:
        client.logout()


def check(m, base, out, report, restart, fixture):
    state = json.loads(Path(fixture).read_text())
    assert state['host'] == '127.0.0.1' and state['realImapServer']
    evidence = runpy.run_path(str(Path(__file__).with_name('attachment-evidence.dev.py')))
    client = imaplib.IMAP4(state['host'], state['port'], timeout=10)
    try:
        client.login('fixture', 'synthetic-fixture')
        for name in NAMES + IDENTICAL_FOLDERS:
            assert client.create(name)[0] == 'OK'
            assert client.subscribe(name)[0] == 'OK'
        for body in ['AAAA', 'BBBB']:
            message = ('From: fixture@example.invalid\r\nSubject: ' + SUBJECT + '\r\n'
                       'Message-ID: <imap-lifecycle-duplicate@example.invalid>\r\n'
                       'Date: Tue, 10 Nov 2026 08:00:00 +0000\r\n'
                       'MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="imap-proof"\r\n\r\n'
                       '--imap-proof\r\nContent-Type: text/plain; charset=us-ascii\r\n\r\n' + body + '\r\n'
                       '--imap-proof\r\nContent-Type: application/octet-stream\r\n'
                       'Content-Disposition: attachment; filename="sample.txt"\r\n\r\n' + body + '\r\n'
                       '--imap-proof--\r\n').encode()
            assert client.append(NAMES[0], None, None, message)[0] == 'OK'
        for _ in range(2):
            assert client.append(IDENTICAL_FOLDERS[0], None, None, evidence['identical_message']())[0] == 'OK'
        # Consume a destination UID so that the move cannot match identical numeric keys.
        assert client.append(IDENTICAL_FOLDERS[1], r'(\Deleted)', None,
                             b'Subject: disposable UID fixture\r\n\r\nPlaceholder.\r\n')[0] == 'OK'
        assert client.select(IDENTICAL_FOLDERS[1])[0] == 'OK'
        assert client.expunge()[0] == 'OK'
    finally:
        client.logout()

    def wait(operation, seconds=30):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            value = operation()
            if value:
                return value
            time.sleep(.1)
        raise TimeoutError('Native IMAP lifecycle condition timed out')

    root = '''const {MailServices}=ChromeUtils.importESModule("resource:///modules/MailServices.sys.mjs");
      const server=[...MailServices.accounts.allServers].find(s=>s.type==='imap');if(!server)throw Error('Isolated IMAP account missing: '+JSON.stringify([...MailServices.accounts.allServers].map(s=>({type:s.type,host:s.hostName,port:s.port}))));Services.io.offline=false;server.password='synthetic-fixture';const root=server.rootFolder;'''
    m.js(root + 'server.performExpand(window.msgWindow);')
    wait(lambda: m.js(root + 'return arguments[0].every(name=>root.containsChildNamed(name));', [NAMES + IDENTICAL_FOLDERS]))
    for name, count in zip(NAMES + IDENTICAL_FOLDERS, [2, 0, 0, 2, 0]):
        m.js(root + 'MailServices.imap.selectFolder(root.getChildNamed(arguments[0]),null,null);', [name])
        wait(lambda: m.js(root + 'return root.getChildNamed(arguments[0]).getTotalMessages(false)===arguments[1];', [name, count]))
    stages = {}
    report['imapLifecycle'] = {'passed': False, 'stages': stages,
        'mutationActor': 'Privileged test harness; no added extension permissions',
        'helperSha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest()}

    def page():
        m.js('window.gTabmail.openTab("contentTab",{url:arguments[0]});', [base+'options.html'])
        wait(lambda: m.js('return window.gTabmail.currentTabInfo.browser?.currentURI.spec.endsWith("/options.html");'))
        wait(lambda: m.page('return document.readyState==="complete";'))

    def observe(stage, expected):
        def snapshot():
            return m.page('''return (async()=>{const b=window.wrappedJSObject.browser;let list=await b.messages.query({subject:arguments[0]});const rows=[];
              while(true){for(const message of list.messages){if(message.subject!==arguments[0])continue;const raw=await b.messages.getRaw(message.id,{decrypt:false,data_format:'BinaryString'});rows.push({id:message.id,headerMessageId:message.headerMessageId,folderId:message.folderId??message.folder?.id??null,read:message.read,flagged:message.flagged,raw});}if(!list.id)break;list=await b.messages.continueList(list.id);}return rows;})();''', [SUBJECT])
        rows = wait(lambda: (rows if len(rows := snapshot()) == expected else None))
        for row in rows:
            raw = row.pop('raw').encode('latin1')
            row['rawSha256'] = hashlib.sha256(raw).hexdigest()
            row['bodySha256'] = hashlib.sha256(BytesParser(policy=default).parsebytes(raw).get_body().get_payload(decode=True)).hexdigest()
            row['rawBytes'] = len(raw)
        assert len({row['id'] for row in rows}) == expected
        assert len({row['headerMessageId'] for row in rows}) == 1
        stages[stage] = {'messages': rows, 'folderCounts': m.js(root + 'return arguments[0].map(name=>root.getChildNamed(name).getTotalMessages(false));', [NAMES])}
        return rows

    page()
    audit = m.page('return window.wrappedJSObject.browser.storage.local.get("linkAuditLog");')
    rights = m.page('''return (async()=>{const b=window.wrappedJSObject.browser;return {accountsRead:await b.permissions.contains({permissions:['accountsRead']}),onMoved:!!b.messages.onMoved,onCopied:!!b.messages.onCopied,onDeleted:!!b.messages.onDeleted};})();''')
    assert not any(rights.values()), rights
    initial = observe('initial', 2)
    assert len({r['bodySha256'] for r in initial}) == 2
    keys = m.js(root + 'return [...root.getChildNamed(arguments[0]).messages].map(h=>h.messageKey).sort((a,b)=>a-b);', [NAMES[0]])
    for key, destination, move in [(keys[0], NAMES[1], False), (keys[1], NAMES[2], True)]:
        result = m.js(root + '''const done=arguments[arguments.length-1],source=root.getChildNamed(arguments[0]);
          MailServices.copy.copyMessages(source,[source.GetMessageHeader(arguments[1])],root.getChildNamed(arguments[2]),arguments[3],
            {onStartCopy(){},onProgress(){},setMessageKey(){},getMessageId(){return null;},onStopCopy(status){done({status});},QueryInterface:ChromeUtils.generateQI(['nsIMsgCopyServiceListener'])},null,false);''', [NAMES[0], key, destination, move], asynchronous=True)
        assert result['status'] == 0, result
        rows = observe('moved' if move else 'copied', 3)
        assert {r['bodySha256'] for r in rows} == {r['bodySha256'] for r in initial}
        if move:
            assert sorted(r['bodySha256'] for r in rows) == sorted(r['bodySha256'] for r in stages['copied']['messages'])
        else:
            assert sorted(sum(r['bodySha256'] == key for r in rows) for key in {r['bodySha256'] for r in rows}) == [1, 2]
    m.js(root + 'const folder=root.getChildNamed(arguments[0]),headers=[...folder.messages];folder.markMessagesRead(headers,true);folder.markMessagesFlagged(headers,true);', [NAMES[0]])
    wait(lambda: any(r['read'] and r['flagged'] for r in observe('flagsChanged', 3)))
    result = m.js(root + '''const done=arguments[arguments.length-1],folder=root.getChildNamed(arguments[0]);folder.deleteMessages([...folder.messages],window.msgWindow,true,false,
      {onStartCopy(){},onProgress(){},setMessageKey(){},getMessageId(){return null;},onStopCopy(status){done({status});},QueryInterface:ChromeUtils.generateQI(['nsIMsgCopyServiceListener'])},false);''', [NAMES[0]], asynchronous=True)
    assert result['status'] == 0, result
    remaining = observe('deleted', 2)
    for name in NAMES:
        result = m.js(root + '''const done=arguments[arguments.length-1];root.getChildNamed(arguments[0]).compact({OnStartRunningUrl(){},OnStopRunningUrl(url,status){done({status});},QueryInterface:ChromeUtils.generateQI(['nsIUrlListener'])},null);''', [name], asynchronous=True)
        assert result['status'] == 0, result
    compacted = observe('compacted', 2)
    assert sorted(r['bodySha256'] for r in compacted) == sorted(r['bodySha256'] for r in remaining)
    retained = evidence['seed'](m, compacted[0]['id'])
    assert retained['proof'] == f"raw-v1:{compacted[0]['rawBytes']}:{compacted[0]['rawSha256']}", retained
    identical = evidence['seed_identical_pair'](m, wait)
    identical_report = {'currentOnlyOnSeededOccurrence': True}
    report['imapLifecycle']['identicalOccurrences'] = identical_report
    native_probe = {}
    imap_probe = {}
    identical_report['nativeLocators'] = native_probe
    identical_report['serverLocators'] = imap_probe

    def observe_native(stage, mark=False):
        imap_probe[stage] = server_occurrences(state, IDENTICAL_FOLDERS)
        if mark:
            evidence['native_occurrence_rows'](m, root, IDENTICAL_FOLDERS, mark_first_folder=True)

        def matches_server():
            native_probe[stage] = evidence['native_occurrence_rows'](m, root, IDENTICAL_FOLDERS)
            return all([message['key'] for message in row['messages']] == imap_probe[stage][row['name']]['uids']
                       for row in native_probe[stage])

        # A SELECT updates the count before all matching headers are present.
        wait(matches_server)

    observe_native('seeded', mark=True)
    evidence['begin_occurrence_transfer'](m, root, IDENTICAL_FOLDERS, move=True)
    for name in IDENTICAL_FOLDERS:
        m.js(root + 'MailServices.imap.selectFolder(root.getChildNamed(arguments[0]),null,null);', [name])

    def verify_identical(stage):
        wait(lambda: m.js(root + 'return arguments[0].map(name=>root.getChildNamed(name).getTotalMessages(false));',
                          [IDENTICAL_FOLDERS]) == [0, 2])
        identical_report[stage] = evidence['verify_identical_pair'](m, wait, identical)
        observe_native(stage)

    def close_probe_tabs():
        m.js('''for(const tab of [...window.gTabmail.tabInfo])
          if(tab.mode.name==="mailMessageTab"||tab.browser?.currentURI.spec.startsWith("moz-extension:"))window.gTabmail.closeTab(tab);''')

    verify_identical('batchMoved')
    native_probe['moveNotifications'] = evidence['end_occurrence_transfer'](m)
    with TemporaryDirectory(prefix='thundy-imap-identity-backup-', dir=out) as directory:
        backup = Path(directory) / 'profile'
        close_probe_tabs()
        m = restart(backup_to=backup)
        page()
        after = observe('restarted', 2)
        report['imapLifecycle']['retainedAttachmentEvidence'] = evidence['verify'](m, after, retained)
        verify_identical('restarted')
        close_probe_tabs()
        m = restart(restore_from=backup)
        page()
        verify_identical('profileRestored')
    evidence['begin_occurrence_transfer'](m, root, IDENTICAL_FOLDERS[::-1], move=False)
    m.js(root + 'MailServices.imap.selectFolder(root.getChildNamed(arguments[0]),null,null);', [IDENTICAL_FOLDERS[0]])
    wait(lambda: m.js(root + 'return arguments[0].map(name=>root.getChildNamed(name).getTotalMessages(false));',
                      [IDENTICAL_FOLDERS]) == [2, 2])
    observe_native('batchCopied')
    native_probe['copyNotifications'] = evidence['end_occurrence_transfer'](m)
    assert imap_probe['seeded'][IDENTICAL_FOLDERS[0]]['uids'] != imap_probe['batchMoved'][IDENTICAL_FOLDERS[1]]['uids']
    assert imap_probe['batchMoved'] == imap_probe['restarted'] == imap_probe['profileRestored']
    assert sorted(r['bodySha256'] for r in after) == sorted(r['bodySha256'] for r in compacted)
    assert m.page('return window.wrappedJSObject.browser.storage.local.get("linkAuditLog");') == audit
    assert stages['restarted']['folderCounts'] == [0, 1, 1]
    report['imapLifecycle'].update(passed=True, realThunderbirdAPIs=True, realImapServer=True,
        loopbackOnly=True, synthetic=True, liveProviderCalls=False, auditUnchanged=True, permissions=rights,
        scope='Actual IMAP copy/move/flags/delete/compact/restart with read-only extension observations. No durable occurrence inference, retention change or permission addition.')
    return m
