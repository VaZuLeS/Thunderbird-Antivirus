// Durable, allowlisted proof of the existing candidate gate, without profiles or URLs.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {validateReports,packageIdentity,languages}=require('./candidate-evidence.js');
const hash=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>value?.[key]!==undefined).map(key=>[key,value[key]]));
const booleans=(value,keys)=>Object.fromEntries(keys.filter(key=>typeof value?.[key]==='boolean').map(key=>[key,value[key]]));
const version=value=>typeof value==='string'&&/^\d+(?:\.\d+){0,3}(?:[a-z]\d*)?(?:esr)?$/i.test(value)?value:undefined;
const language=value=>languages.includes(value?.split('-')[0])?value.split('-')[0]:undefined;
function audit(record) {
    if(!record)return undefined;
    return {outcome:['PENDING','OPENED','OPEN_ERROR','ABORTED'].includes(record.outcome)?record.outcome:null,decidedAt:Number.isFinite(record.decidedAt)?record.decidedAt:null,...(Number.isSafeInteger(record.openAttempts)?{openAttempts:record.openAttempts}:{}),id:hash(record.id),recordSha256:hash(Object.fromEntries(Object.keys(record).sort().map(key=>[key,record[key]])))};
}
function native(report) {
    const restart=value=>value?{...pick(value,['storagePreserved','auditRecordsPreserved']),uiLanguage:language(value.uiLanguage),addon:{version:version(value.addon?.version),...(typeof value.addon?.active==='boolean'?{active:value.addon.active}:{})}}:undefined;
    const recovery=value=>value?{...pick(value,['storagePreserved','decisionNotInvented','extraOsDispatches']),...(value.record?{record:audit(value.record)}:{})}:undefined;
    const restore = report.backupRestore;
    return {...pick(report,['extensionVersion','xpiSha256','passed','gracefulRestarts','forcedRestarts']),
        previousXpiSha256:typeof report.previousXpiSha256==='string' && /^[0-9a-f]{64}$/.test(report.previousXpiSha256) ? report.previousXpiSha256 : undefined,
        backupRestore:restore?{...booleans(restore,['passed']),restoredVersion:version(restore.restoredVersion),
            ...(Number.isSafeInteger(restore.snapshotRecordsPreserved)?{snapshotRecordsPreserved:restore.snapshotRecordsPreserved}:{})}:undefined,
        clientMatrixTarget:['minimum','current'].includes(report.clientMatrixTarget)?report.clientMatrixTarget:undefined,
        uiLanguage:language(report.uiLanguage),client:{capabilities:{browserName:report.client?.capabilities?.browserName==='thunderbird'?'thunderbird':undefined,browserVersion:version(report.client?.capabilities?.browserVersion)}},
        previousInstallation:{extensionVersion:version(report.previousInstallation?.extensionVersion),
            ...Object.fromEntries(['auditRecord','openedAuditRecord','blockedOsAuditRecord'].map(key=>[key,audit(report.previousInstallation?.[key])]))},
        previousRestart:restart(report.previousRestart),currentRestart:restart(report.currentRestart),
        acknowledgedCrashRecovery:recovery(report.acknowledgedCrashRecovery),pendingCrashRecovery:recovery(report.pendingCrashRecovery),
        finalAuditRecords:report.finalAuditRecords?.map(audit),
        inlineManualScan:pick(report.inlineManualScan,['passed','realThunderbirdAPIs','syntheticTransport','liveProviderCalls','contextRenewed','completed','visibleCompletion','stickyProgressAtTop','inlineProviderFilterVerified','submissions','acceptedReportReads','historicalAuditUnchanged']),
        hybridReportView:report.hybridReportView?booleans(report.hybridReportView,['passed', 'realThunderbirdAPIs', 'syntheticStoredData', 'compactInline', 'separateReports', 'searchWorks', 'textOnly', 'noProviderRequests', 'auditPreserved', 'resourcesPreserved', 'liveProviderCalls']):undefined,
        manualUploadBinding:report.manualUploadBinding?booleans(report.manualUploadBinding,['passed', 'realThunderbirdAPIs', 'realIndexedDB', 'syntheticTransport', 'refusedBeforePost', 'mismatchPreserved', 'uploadSentReported', 'actualBytesVerified', 'actualFilenameUsed', 'matchingReferenceSaved', 'singlePostPerExplicitAttempt', 'auditPreserved', 'liveProviderCalls']):undefined,
        storedSources:report.storedSources?{...booleans(report.storedSources,['passed', 'realThunderbirdAPIs', 'syntheticObservations', 'reportsAndLegacyUnchanged', 'isolatedResponseMessage', 'responsesWithoutVerdict', 'baseline', 'externalConsent'])}:undefined,
        attachmentDownload:booleans(report.attachmentDownload,['passed','inline','popup','menu','archive','settings','linkedReport','originalBytes','noProviderRequests']),
        linkHandoff:booleans(report.linkHandoff,['passed','realThunderbirdAPIs','acceptedOnce','realOsReceiver','acceptedWithoutOsDispatch']),
        localScoreVisibility:booleans(report.localScoreVisibility,['passed','realThunderbirdAPIs','linkVisible','overviewVisible','popupVisible','noExternalServices']),
        apiDebug:report.apiDebug?booleans(report.apiDebug,["passed", "realThunderbirdAPIs", "adminProtected", "backgroundCaptured", "popupCaptured", "httpStatusVisible", "invalidJsonVisible", "exportVerified", "secretsRedacted", "noExtraRequests", "auditPreserved", "disabledCleared", "syntheticTransport", "liveProviderCalls", "viewerPassed", "viewerDocumentSession", "viewerReadOnly", "viewerFilterPause", "viewerExportVerified", "viewerLockCleared"]):undefined,
        failedStoredRecovery:report.failedStoredRecovery?booleans(report.failedStoredRecovery,["passed", "realThunderbirdAPIs", "realIndexedDB", "syntheticProviderPayload", "messageView", "popupView", "earlierFailuresPreserved", "responseCountersPreserved", "storedSnapshotAgrees", "localFindingAgrees", "auditPreserved", "idempotent", "liveProviderCalls"]):undefined,
        hybridStoredRefresh:report.hybridStoredRefresh?booleans(report.hybridStoredRefresh,['passed','realThunderbirdAPIs','realIndexedDB','syntheticProviderPayload','liveProviderCalls','pendingAdvanced','sameContext','messageView','popupView','capacityReasonVisible','historyPreserved','auditPreserved','readCountersStable','storedVerdictRetained','unfinishedReportPreserved','localFindingAgrees','storedSnapshotAgrees']):undefined,
        protectionProfile:report.protectionProfile?booleans(report.protectionProfile,['passed','realThunderbirdAPIs','realDownloadsAPI','nativeFilePicker','exportedSavedPolicy','explicitUiImport','previewReadOnly','cancelPreserved','unrelatedDataPreserved','v1Compatible','noConsentOrPermissionGrant','noProviderRequests','appearanceProfileCompatible']):undefined,
        storageConcurrency:report.storageConcurrency?{
            ...booleans(report.storageConcurrency,['passed','realIndexedDB','realThunderbirdEngine','syntheticRecords','liveProviderCalls']),
            startup:booleans(report.storageConcurrency.startup,['sameFailurePromise','originalErrorPreserved','upgradeUnblocked','retrySucceeded','retryCached','openedTwice','cleanupRetried']),
            parallel:booleans(report.storageConcurrency.parallel,['twoNativeConnections','bothRevisionsRetained','distinctArchiveIds','requestSucceededBeforeAbort','firstWriterAborted','followingWriterCommitted','abortedRevisionNotArchived','refreshBeforePruneRetained'])}:undefined,
        storageLifecycle:report.storageLifecycle?{
            ...booleans(report.storageLifecycle,['passed','realThunderbirdAPIs','syntheticRecords','liveProviderCalls','longSessionKeepsAgedRecord']),
            database:booleans(report.storageLifecycle.database,['realIndexedDB','controlledCleanupClock','backwardKeeps','forwardRemoves','oldestGone','retained','unreadableRetained','putRequestSucceededBeforeAbort','aborted','atomicPreserved','byteLimitRefused','byteLimitPreserved']),
            coldOpen:booleans(report.storageLifecycle.coldOpen,['expiredRemoved','freshRetained','futureRetained']),
            audit:{...booleans(report.storageLifecycle.audit,['originalsPreserved','pendingUnchanged','cacheClearKeepsAudit']),...(Number.isSafeInteger(report.storageLifecycle.audit?.count)?{count:report.storageLifecycle.audit.count}:{})},
            profileRestore:booleans(report.storageLifecycle.profileRestore,['passed','auditSnapshotPreserved','analysisSnapshotPreserved','newerEventsSeparatelySaved','newerEventsNotMerged','imapServerNotRolledBack'])}:undefined,
        cryptoContent:booleans(report.cryptoContent,['passed','synthetic','realThunderbirdAPIs','liveProviderCalls','openpgpDecrypted','smimeSignedReadable','smimeEnvelopeConservative','attachmentBytesVerified']),
        inlineFreshManualScan:pick(report.inlineFreshManualScan,['passed','realThunderbirdAPIs','syntheticTransport','liveProviderCalls','contextRenewed','completed','visibleCompletion','stickyProgressAtTop','inlineProviderFilterVerified','submissions','acceptedReportReads','historicalAuditUnchanged']),
        scanCoverage:report.scanCoverage?{...pick(report.scanCoverage,['passed','baselineObserved','realThunderbirdAPIs','syntheticTransport','injectedInventoryFailure','liveProviderCalls','state','assessmentIncomplete','visibleState','visiblePopup','sourceCapacityPreserved','sourceCapacityReason','sourceSessionOnly']),coverage:{attachments:pick(report.scanCoverage.coverage?.attachments,['readFailed'])}}:undefined,
        scanCapacity:pick(report.scanCapacity,['passed','syntheticCoordinatorEnvironment','realThunderbirdEngine','retainedActive','rejectedBeforePreparation','deferredIsIncomplete','reuseAtCapacity','retryAfterCompletion']),
        automaticScans:booleans(report.automaticScans,['passed','bothProvidersWithoutLinkClick','popupClosedDuringRetry','duplicateDisplayReused','unlisted','noFullSubmission','syntheticTransport']),providerResults:booleans(report.providerResults,['passed','partialMaliciousBlocks','terminalUnknownRetainsFinding','brandDoesNotEscalate','refreshWithoutSubmission','bothViewsAgree','hybridExpertDetails','actionScopedQuota','providerWideQuota','syntheticTransport']),administration:booleans(report.administration,['passed','protectedDisplaySettings'])};
}
function browser(report) {
    return {...pick(report,['schemaVersion','kind','language','sourceFingerprint','view','cssZoom','matrix','failed','passed','planned']),
        browser:version(report.browser),playwright:version(report.playwright),axe:version(report.axe),
        results:report.results.map(row=>pick(row,['id','lang','view','kind','width','scheme','state','populated','url','scenario','density','status']))};
}
function healthy(thunderbird,browserUi) {
    if(!Array.isArray(thunderbird)||!Array.isArray(browserUi)||thunderbird.some(r=>r.passed!==true||r.error||(r.storageLifecycle&&r.storageLifecycle.passed!==true)||(r.storageConcurrency&&r.storageConcurrency.passed!==true)||(r.protectionProfile&&r.protectionProfile.passed!==true)||(r.hybridStoredRefresh&&r.hybridStoredRefresh.passed!==true)||(r.apiDebug&&r.apiDebug.passed!==true)||(r.failedStoredRecovery&&r.failedStoredRecovery.passed!==true)||(r.manualUploadBinding&&r.manualUploadBinding.passed!==true)||(r.hybridReportView&&r.hybridReportView.passed!==true))||browserUi.some(r=>r.fatalError||r.failed!==0||r.results?.some(row=>row.status!=='passed'||row.error||row.errors?.length||row.violations?.length)))throw Error('Refusing failed release evidence');
}
function create(identity,thunderbird,browserUi,commit) {
    // Validate BEFORE projection: a raw failure must never disappear in redaction.
    healthy(thunderbird,browserUi);
    validateReports(identity,thunderbird,browserUi);
    const result={schemaVersion:1,kind:'thundy-release-acceptance',...identity,commit,
        originalReportsSha256:hash({thunderbird,browserUi}),
        limits:{unsignedEvidence:true,syntheticProviderResponses:true,realProviderAccountsVerified:false,windowsVerified:false,macosVerified:false,screenReadersVerified:false,automaticUpdateChannelVerified:false},
        thunderbird:thunderbird.filter(r=>r.extensionVersion===identity.extensionVersion&&r.xpiSha256===identity.packageSha256).map(native),browserUi:browserUi.filter(r=>r.sourceFingerprint===identity.sourceFingerprint).map(browser)};
    validateReports(identity,result.thunderbird,result.browserUi);
    return result;
}
function verify(evidence,identity) {
    if(evidence?.schemaVersion!==1||evidence.kind!=='thundy-release-acceptance'||Object.keys(identity).some(key=>evidence[key]!==identity[key]))throw Error('Release acceptance identity mismatch');
    healthy(evidence.thunderbird,evidence.browserUi);
    validateReports(evidence,evidence.thunderbird,evidence.browserUi);
    return true;
}
function write(root=path.resolve(__dirname,'..')) {
    const identity=packageIdentity(root),file=path.join(root,'docs/audits/candidate-'+identity.extensionVersion.replaceAll('.','_')+'.json');
    const evidence=JSON.parse(fs.readFileSync(file));
    if(Object.keys(identity).some(key=>evidence[key]!==identity[key]))throw Error('Candidate evidence identity mismatch');
    const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
    const output=path.join(root,'build','acceptance-'+identity.extensionVersion+'.json');
    fs.writeFileSync(output,JSON.stringify(create(identity,evidence.thunderbird,evidence.browserUi,commit),null,2)+'\n');
    return output;
}
if(require.main===module){try{console.log(write());}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={create,verify,write};
