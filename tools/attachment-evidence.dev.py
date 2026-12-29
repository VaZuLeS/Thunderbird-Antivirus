"""Verify retained attachment reputation using a synthetic message and the native APIs."""
import hashlib

IDENTICAL_SUBJECT = 'Thundy byte-identical occurrences'
NATIVE_MARKER = 'thundyTestOccurrence'


def identical_message():
    return (
        'From: fixture@example.invalid\r\nTo: receiver@example.invalid\r\n'
        'Date: Tue, 10 Nov 2026 08:00:00 +0000\r\n'
        f'Subject: {IDENTICAL_SUBJECT}\r\n'
        'Message-ID: <identical-occurrences@example.invalid>\r\nMIME-Version: 1.0\r\n'
        'Content-Type: multipart/mixed; boundary="identical-occurrence"\r\n\r\n'
        '--identical-occurrence\r\nContent-Type: text/plain\r\n\r\nSynthetic message.\r\n'
        '--identical-occurrence\r\nContent-Type: application/octet-stream\r\n'
        'Content-Disposition: attachment; filename="same.txt"\r\n\r\nSame attachment.\r\n'
        '--identical-occurrence--\r\n'
    ).encode('ascii')


def observe_identical_pair(m, wait):
    def observe():
        return m.page('''return (async()=>{
          const b=window.wrappedJSObject.browser,raw=await b.runtime.getBackgroundPage(),bg=raw.wrappedJSObject||raw;
          let list=await b.messages.query({subject:arguments[0]});
          const messages=[];
          while(true){
            for(const message of list.messages)if(message.subject===arguments[0])messages.push(message);
            if(!list.id)break;
            list=await b.messages.continueList(list.id);
          }
          if(messages.length!==2)return null;
          const db=await bg.getSharedDB(),results=[];
          for(const message of messages){
            const key=bg.resolveMessageStorageKey(message);
            const record=await bg.getFromStore(db,'hybridanalysis',key,bg.messageReportOptions(message));
            const proof=await bg.attachmentMessageContentProof(message);
            const rawBytes=await b.messages.getRaw(message.id,{decrypt:false,data_format:'BinaryString'});
            results.push({id:message.id,headerMessageId:message.headerMessageId,proof,rawBytes,
              current:!!record?.attachments?.length});
          }
          return results;
        })();''', [IDENTICAL_SUBJECT])

    rows = wait(observe)
    assert len({row['id'] for row in rows}) == 2, rows
    assert {row['headerMessageId'] for row in rows} == {'identical-occurrences@example.invalid'}, rows
    raw_messages = [row.pop('rawBytes').encode('latin1') for row in rows]
    assert raw_messages[0] == raw_messages[1], rows
    expected = f'raw-v1:{len(raw_messages[0])}:{hashlib.sha256(raw_messages[0]).hexdigest()}'
    assert all(row['proof'] == expected for row in rows), rows
    return rows


def seed_identical_pair(m, wait):
    before = observe_identical_pair(m, wait)
    assert not any(row['current'] for row in before), before
    expected = seed(m, before[0]['id'])
    after = observe_identical_pair(m, wait)
    assert {row['id'] for row in after if row['current']} == {before[0]['id']}, after
    return expected


def verify_identical_pair(m, wait, expected):
    rows = observe_identical_pair(m, wait)
    summary = verify(m, rows, expected)
    assert summary['verifiedRetainedWarnings'] == 2, summary
    return summary


def native_occurrence_rows(m, root_script, names, *, mark_first_folder=False):
    """Observe private message locators in the two disposable test folders."""
    return m.js(root_script + '''const [names,marker,label,mark]=arguments;
      return names.map((name,index)=>{
        const folder=root.getChildNamed(name);
        const headers=[...folder.messages].filter(h=>h.subject===label).sort((a,b)=>a.messageKey-b.messageKey);
        if(mark&&index===0){
          if(headers.length!==2)throw Error('Two test headers required for the marker probe');
          headers.forEach((hdr,n)=>hdr.setStringProperty(marker,n===0?'A':'B'));
          folder.msgDatabase.commit(Ci.nsMsgDBCommitType.kLargeCommit);
        }
        return {name,messages:headers.map(h=>({
          key:h.messageKey,storeToken:h.storeToken,marker:h.getStringProperty(marker)
        }))};
      });''', [names, NATIVE_MARKER, IDENTICAL_SUBJECT, mark_first_folder])


def begin_occurrence_transfer(m, root_script, names, *, move):
    """Record the native notification before running the batch copy or move."""
    result = m.js(root_script + '''
      const [names,move,label,marker]=arguments;
      const from=root.getChildNamed(names[0]),to=root.getChildNamed(names[1]);
      const headers=[...from.messages].filter(h=>h.subject===label);
      if(headers.length!==2)throw Error('Two synthetic source headers required');
      const events=[];
      const summarize=(hdr)=>({key:hdr.messageKey,marker:hdr.getStringProperty(marker)});
      const service=MailServices.mfn;
      const listener={
        msgsMoveCopyCompleted(moved,original,dest,targets){
          if(dest.URI===to.URI&&original.every(h=>h.subject===label)){
            events.push({moved,original:original.map(summarize),targets:targets?.map(summarize)??null});
          }
        },
        msgKeyChanged(oldKey,header){
          if(header.subject===label&&header.folder?.URI===to.URI){
            events.push({oldKey,replacement:summarize(header)});
          }
        },
        QueryInterface:ChromeUtils.generateQI(["nsIMsgFolderListener"])
      };
      service.addListener(listener,Ci.nsIMsgFolderNotificationService.msgsMoveCopyCompleted|
        Ci.nsIMsgFolderNotificationService.msgKeyChanged);
      window.thundyFixtureOccurrenceTransfer={events,close:()=>service.removeListener(listener)};
      const done=arguments[arguments.length-1];
      MailServices.copy.copyMessages(from,headers,to,move,
        {onStartCopy(){},onProgress(){},setMessageKey(){},getMessageId(){return null;},
         onStopCopy(status){done({status});},QueryInterface:ChromeUtils.generateQI(["nsIMsgCopyServiceListener"])},
        null,false);''', [names, move, IDENTICAL_SUBJECT, NATIVE_MARKER], asynchronous=True)
    assert result['status'] == 0, result


def end_occurrence_transfer(m):
    return m.js('''const probe=window.thundyFixtureOccurrenceTransfer;
      probe.close();delete window.thundyFixtureOccurrenceTransfer;return probe.events;''')


def seed(m, message_id):
    return m.page('''return (async()=>{
      const b=window.wrappedJSObject.browser,raw=await b.runtime.getBackgroundPage(),bg=raw.wrappedJSObject||raw;
      const message=await b.messages.get(arguments[0]),[part]=await b.messages.listAttachments(message.id);
      const file=await b.messages.getAttachmentFile(message.id,part.partName);
      const proof=await bg.attachmentMessageContentProof(message);
      if(!proof)throw Error('Missing native message content proof');
      const digest=await bg.get_sha256_hash(await file.arrayBuffer());
      const key=bg.resolveMessageStorageKey(message),db=await bg.getSharedDB();
      await bg.updateStore(db,'hybridanalysis',key,previous=>{
        const record=previous||{messageHeader:key};
        const item={partName:part.partName,attachment_name:part.name,hybrid_sha256:digest,
          messageContentProof:proof,virustotalObservedAt:new Date().toISOString(),
          virustotal_stats:{malicious:1,suspicious:0}};
        record.attachments=[...(record.attachments||[]).filter(entry=>entry.partName!==part.partName),item];
        record.updatedAt=Date.now();
        return record;
      },bg.messageReportOptions(message,{preserveReports:true}));
      return {proof,digest};
    })();''', [message_id])


def verify(m, rows, expected):
    results = m.page('''return (async()=>{
      const b=window.wrappedJSObject.browser,raw=await b.runtime.getBackgroundPage(),bg=raw.wrappedJSObject||raw;
      const results=[];
      for (const id of arguments[0]) {
        const message=await b.messages.get(id),[part]=await b.messages.listAttachments(id);
        const file=await b.messages.getAttachmentFile(id,part.partName);
        const digest=await bg.get_sha256_hash(await file.arrayBuffer());
        const proof=await bg.attachmentMessageContentProof(message);
        const current=await bg.getFromStore(await bg.getSharedDB(),'hybridanalysis',
          bg.resolveMessageStorageKey(message),bg.messageReportOptions(message));
        const retained=(await bg.collectAttachmentFindings(message)).some(row=>
          row.provider==='VirusTotal'&&row.verdict==='malicious'&&row.source==='archive');
        results.push({digest,proof,retained,current:!!current?.attachments?.length});
      }
      return results;
    })();''', [[row['id'] for row in rows]])
    matches = [result for result in results if result['digest'] == expected['digest'] and result['proof'] == expected['proof']]
    assert matches and all(result['retained'] for result in matches), results
    assert all(not result['retained'] for result in results if result not in matches), results
    assert not any(result['current'] for result in results), results
    return {'verifiedRetainedWarnings': len(matches), 'otherMessagesUnassigned': len(results) - len(matches),
            'noCurrentScanInherited': True}
