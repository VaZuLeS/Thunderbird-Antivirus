"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { fixtures } = require("../enterprise/test/design-fixtures.cjs"),
  { fixture } = require("../enterprise/test/alert-review-fixtures.cjs"),
  { CapacityAlerts } = require("../enterprise/capacity_alerts.cjs"),
  { reviewHtml } = require("../enterprise/capacity_alerts_review.cjs");
const languages = ["en", "de", "fr", "es", "it", "pl"];
function createReviews() {
  const cleanup = [],
    pages = new Map(),
    kinds = [];
  try {
    for (const empty of [false, true]) {
      const f = fixtures(empty);
      cleanup.push(() => f.cleanup());
      for (const kind of Object.keys(f.data)) {
        if (!kinds.includes(kind)) kinds.push(kind);
        for (const lang of languages)
          pages.set(
            `/review/${kind}/${empty ? "empty" : "full"}/${lang}`,
            f.html(kind, lang),
          );
      }
    }
    const f = fixture(true, { maxPending: 5 });
    cleanup.push(() => f.cleanup());
    const source = () => fs.readFileSync(f.store.journal.logPath);
    f.monitor.observe(source());
    f.advance(1);
    f.accept(1);
    f.monitor.observe(source());
    f.advance(1000);
    f.monitor.observe(source());
    f.advance(1000);
    f.monitor.observe(source());
    const keys = crypto.generateKeyPairSync("ed25519"),
      policy = {
        trustedContext: f.pub,
        warningPercent: 80,
        recoveryPercent: 70,
        cooldownMs: 1000,
        maxPending: 100,
      },
      monitor = new CapacityAlerts({
        ...policy,
        directory: path.join(f.root, "capacity"),
        signerKeyId: "ui-capacity",
        signerPrivateKey: keys.privateKey,
        clock: () => f.monitor.journal.now(),
      });
    cleanup.push(() => monitor.close());
    monitor.observeJournals(fs.readFileSync(f.journal), source());
    monitor.acknowledge(monitor.pending()[0].notificationId, {
      consumerId: "synthetic-admin",
    });
    f.monitor.acknowledge(f.monitor.pending()[0].notificationId, {
      consumerId: "synthetic-collector",
    });
    f.advance(1);
    monitor.observeJournals(fs.readFileSync(f.journal), source());
    const content = fs.readFileSync(monitor.journal.logPath),
      context = {
        ...policy,
        signerKeyId: "ui-capacity",
        signerPublicKey: keys.publicKey,
      };
    kinds.push("capacity-alerts");
    for (const empty of [false, true])
      for (const lang of languages)
        pages.set(
          `/review/capacity-alerts/${empty ? "empty" : "full"}/${lang}`,
          reviewHtml(empty ? "" : content, context, lang),
        );
    return {
      pages,
      kinds,
      cleanup: () => cleanup.reverse().forEach((fn) => fn()),
    };
  } catch (error) {
    cleanup.reverse().forEach((fn) => fn());
    throw error;
  }
}
// Runs in an isolated browser context; only synthetic Thunderbird API responses.
function addonMock({
  catalog,
  lang,
  mode = "system",
  version,
  populated = false,
  scenario = "ready",
  density = "comfortable",
}) {
  const state = {
      thundyAppearance: mode,
      thundyAccent: "ocean",
      thundyDensity: density,
      externalAnalysisConsent: false,
    },
    callbacks = [], runtimeCallbacks = [];
  window.uiTest = {
    debugEnabled: populated && location.pathname.endsWith('/api_debug.html'),
    debugCleared:false,
    writes: [],
    failSave: false,
    failLoad: false,
    permissionRequests: 0,
    downloads: [],
    approvals: 0,
    linkSubmissions: 0,
    notify: value => runtimeCallbacks.forEach(fn => fn(value)),
  };
  const t = (key, values = []) => {
    const item = catalog[key];
    if (!item) return "";
    if (!Array.isArray(values)) values = [values];
    return item.message.replace(/\$([A-Z0-9_]+)\$/g, (all, name) => {
      const p = item.placeholders?.[name.toLowerCase()];
      return p
        ? p.content.replace(/\$(\d+)/g, (_, i) => values[Number(i) - 1] ?? "")
        : all;
    });
  };
  window.browser = {
    i18n: { getUILanguage: () => lang, getMessage: t },
    theme: {
      getCurrent: async () => ({}),
      onUpdated: { addListener: () => {} },
    },
    storage: {
      local: {
        get: async () => {
          if (uiTest.failLoad) throw Error("synthetic load failure");
          return { ...state };
        },
        set: async (p) => {
          if (uiTest.failSave) throw Error("synthetic save failure");
          uiTest.writes.push(p);
          Object.assign(state, p);
          const changes = Object.fromEntries(
            Object.entries(p).map(([k, newValue]) => [k, { newValue }]),
          );
          callbacks.forEach((fn) => fn(changes, "local"));
        },
        remove: async (k) => {
          delete state[k];
        },
      },
      onChanged: { addListener: (fn) => callbacks.push(fn) },
    },
    permissions: {
      getAll: async () => ({}),
      request: async () => {
        uiTest.permissionRequests++;
        return false;
      },
      remove: async () => true,
      contains: async () => false,
    },
    tabs: { query: async () => [{ id: 1 }] },
    messageDisplay: {
      getDisplayedMessages: async () => ({
        messages: populated
          ? [
              {
                id: 42,
                headerMessageId: "synthetic-message",
                subject: "Synthetic message",
                author: "sender@example.invalid",
              },
            ]
          : [],
      }),
    },
    runtime: {
      getURL: (p) => new URL(p, location.origin).href,
      getManifest: () => ({ version }),
      openOptionsPage: async () => {},
      onMessage: { addListener: fn => runtimeCallbacks.push(fn), removeListener: fn => {const i=runtimeCallbacks.indexOf(fn);if(i>=0)runtimeCallbacks.splice(i,1);} },
      sendMessage: async (p) => {
        if (p.action === 'linkReviewOptions') return {success:true, options:[{provider:'urlscan',name:'urlscan.io',code:null}]};
        if (p.action === 'prepareProviderTransfer') return {success:true,id:'synthetic-transfer',provider:'urlscan.io',
          target:'https://example.invalid/synthetic',visibility:'unlisted',possibleDuplicate:uiTest.linkChecked === true};
        if (p.action === 'submitProviderTransfer') {
          if (++uiTest.linkSubmissions === 1) return {status:'error',code:'network_error',
            submission:{state:'unconfirmed',provider:'urlscan',checked:false}};
          return {status:'success'};
        }
        if (p.action === 'recheckLinkSubmission') {
          uiTest.linkChecked = true;
          return {success:true,submission:{state:scenario === 'recovered' ? 'accepted' : 'unconfirmed',provider:'urlscan',checked:true}};
        }
        if (p.action === 'returnFromLinkReview') {
          uiTest.linkReturned = true;
          return {success:true};
        }
        if (p.action === 'attachmentDownloadCommand') {
          if (p.op === 'status') return {success:true,details:{name:'fixture.pdf',score:70,threshold:70,
            state:'complete',mode:scenario==='blocked'?'block':'warn',reason:'threshold',report:true}};
          if (p.op === 'refresh') {
            uiTest.attachmentRefreshes=(uiTest.attachmentRefreshes||0)+1;
            return {success:true,changed:true,details:{name:'fixture.pdf',score:12,threshold:70,state:'complete',mode:'allow',report:true}};
          }
          if (p.op === 'save') {
            uiTest.attachmentSaves=(uiTest.attachmentSaves||0)+1;
            return {success:true,saved:true};
          }
          return {success:true};
        }
        if(p.action === 'readHybridReport') {
          uiTest.reportReads=(uiTest.reportReads||0)+1;
          if(scenario==='unavailable')return {success:false};
          return {success:true,report:{schemaVersion:2,kind:'thundy-hybrid-report',resourceRef:'link:0',resource:{url:'https://controlled.example.invalid/'+'long-path-'.repeat(12)+'?value=1#fragment',sha256:'ab'.repeat(32)},local:{score:12,state:'checked'},capturedAt:Date.now(),truncated:true,
            reports:[0,1].map(i=>({index:i+1,verdict:i?'malicious':'none',completion:'complete',completionConfirmed:i===0,signals:[{code:'threat_score',verdict:i?'malicious':'none',value:i?90:0}],observedAt:Date.now()-1000,truncated:false,emptySections:['processes'],missingSections:['certificates'],sections:[{id:'assessment',rows:[[{key:'job_id',value:'synthetic-job-'+i},{key:'environment_description',value:i?'Second environment':'First environment'},{key:'threat_score',value:i?90:0},{key:'whitelisted',value:false}]]},{id:'network',rows:[[{key:'domains',value:'indicator-'+i+'.invalid'}]]}]}))}};
        }
        if(p.action === 'getMessageAnalysis' && scenario === 'pending') await new Promise(resolve => {uiTest.finishSource=resolve;});
        return         p.action === 'linkApprovalCommand'
          ? p.op === 'status'
            ? scenario === 'expired' ? {success:false,code:'APPROVAL_EXPIRED'} : {success:true,url:'https://controlled.example.invalid/'+'long-path-'.repeat(12),score:72,heuristicScore:36,until:Date.now()+60000}
            : (uiTest.approvals++, scenario === 'pending' ? await new Promise(resolve => {uiTest.finishApproval=()=>resolve({success:true});}) : {success:scenario !== 'failed',...(scenario === 'failed'?{code:'APPROVAL_CHANGED'}:{})})
          : p.action === "securityCommand"
          ? p.op==='apiDebugReport' ? {success:true,report:{schemaVersion:2,kind:'thundy-api-debug',runs:uiTest.debugCleared?[]:[{id:1,purpose:'manual',state:'failed',startedAt:Date.now()-1000,events:[{phase:'precondition',at:Date.now()-1000,provider:'hybridanalysis',state:'complete'},{phase:'attempt',at:Date.now()-500,state:'running'},{phase:'response',at:Date.now(),httpStatus:403},{phase:'persistence',at:Date.now(),state:'failed',reason:'storage_failed'}]}],entries:uiTest.debugCleared?[]:[{id:2,runId:1,request:{provider:'hybridanalysis',endpoint:'/api/v2/quick-scan/:reference',method:'GET'},attempts:[{status:403,durationMs:20,contentType:'json'}],networkStarted:true,reason:'permission',bodyState:'json',response:{message:'[redacted string]'}}],pending:[],dropped:0}}
          : p.op==='apiDebugClear' ? (uiTest.debugCleared=true,{success:true})
          : p.op==='apiDebugStatus' ? {success:true,enabled:uiTest.debugEnabled===true}
          : p.op==='apiDebugSet' ? (uiTest.debugEnabled=p.enabled,{success:true,enabled:p.enabled})
          : p.op==='configure' ? (uiTest.attachmentPolicy=p.attachmentPolicy,uiTest.linkAudit=p.linkAudit,{success:true})
          : {success:true,protected:false,unlocked:true,approvalConfigured:false,policy:{enabled:false,threshold:50,unknown:'warn',revision:0},
            attachmentPolicy:uiTest.attachmentPolicy,linkAudit:uiTest.linkAudit}
          : p.action === 'securitySettingsWrite'
          ? (await window.browser.storage.local.set(p.values),{success:true})
          : p.action === "getLinkAuditSummary"
          ? {success:true,summary:{outcomes:populated?{OPENED:1,ABORTED:1}:{},risky:populated?1:0,total:populated?2:0,matched:populated?2:0}}
          : ["getLinkAudit","getLinkAuditPage"].includes(p.action)
          ? {
              success: true,
              records: (populated
                ? [
                    {
                      id: "synthetic-open",
                      checkedAt: Date.parse("2026-10-15T08:03:00Z"),
                      clickedAt: Date.parse("2026-10-15T08:00:00Z"),
                      decidedAt: Date.parse("2026-10-15T08:00:01Z"),
                      outcome: "OPENED",
                      url: "https://opened.example.invalid/path?x=1",
                      score: 9,
                      scoreAtDecision: 72,
                      scoreSource: "local",
                      verdict: "CLEAN",
                      verdictAtDecision: "MALICIOUS",
                      provider: "none",
                      providerAtDecision: "none",
                      reasons: [],
                      providerReasons: [],
                    },
                    {
                      id: "synthetic-abort",
                      clickedAt: Date.parse("2026-10-15T08:02:00Z"),
                      decidedAt: Date.parse("2026-10-15T08:02:01Z"),
                      outcome: "ABORTED",
                      url: "https://aborted.example.invalid/path",
                      score: 18,
                      scoreAtDecision: 18,
                      scoreSource: "local",
                      verdict: "UNKNOWN",
                      verdictAtDecision: "UNKNOWN",
                      provider: "none",
                      providerAtDecision: "none",
                      cancelReason: "escape",
                      reasons: [],
                      providerReasons: [],
                    },
                  ]
                : []).filter(record => !p.filters?.outcome || record.outcome === p.filters.outcome),
              profileId: "synthetic-local",
              retentionDays: 30,
              maxRecords: 1000,
            }
          : p.action === "getMessageAnalysisRecord"
            ? {success:true,record:null}
          : p.action === "getMessageAnalysis"
            ? {success:scenario!=='unavailable',messageId:p.messageId,contextToken:'synthetic-context',scanJob:{id:"synthetic-job",state:"pending",completed:2,total:2,manualAllowed:true},local:{state:"checked"},rows:[
                {provider:"hybridanalysis",resource:"attachment:1.2",scope:"hash",responses:1,state:"incomplete",verdict:"malicious",assessmentVersion:1,completion:"pending",signals:[{code:"scanner",verdict:"malicious",value:2,total:35},{code:"verdict",verdict:"none"}],conflicts:["mixed_verdicts"],source:"remote",observedAt:1791014400000},
                {provider:"virustotal",resource:"attachment:1.3",scope:"hash",responses:1,state:"checked",verdict:"none",source:"cache",observedAt:1791014400000},
                {provider:"urlhaus",resource:"link:0",scope:"domain",responses:1,state:"checked",verdict:"none",source:"remote",observedAt:1791014400000},
                {provider:"abuseipdb",resource:"message",scope:"ip",state:"failed",verdict:"malicious",source:"stored",responses:1,failures:1,observedAt:1791014400000},
                {provider:"urlscan",resource:"link:1",scope:"url",responses:1,state:"submitted",verdict:"unknown",source:"remote",observedAt:1791014400000}
              ],hybridReports:{"attachment:1.2":{schemaVersion:1,observedAt:1791014400000,sections:[{id:"scanners",rows:[[{key:"name",value:"Synthetic scanner"},{key:"status",value:"malicious"},{key:"positives",value:2},{key:"total",value:35}]]},{id:"mitre",rows:[[{key:"attck_id",value:"T1059"},{key:"tactic",value:"execution"}]]}],emptySections:["certificates"],truncated:false}},resourceLabels:{"attachment:1.2":"same.txt (1.2)","attachment:1.3":"same.txt (1.3)","link:0":"https://first.invalid/path","link:1":"https://second.invalid/path"},availability:{}}
          : p.action === "requestScan"
            ? {success:true,id:"synthetic-retry",state:"queued"}
          : p.action === "getLocalRisk"
            ? { threat: { score: 72, reasons: [] } }
            : { status: "success" };
      },
    },
    downloads: {
      download: async (p) => {
        if(scenario === "failed") throw Error("synthetic download failure");
        uiTest.downloads.push({
          filename: p.filename,
          content: await (await fetch(p.url)).text(),
        });
        if(scenario === "saved") await new Promise(resolve=>{uiTest.finishDownload=resolve;});
        return 1;
      },
    },
  };
}
module.exports = { languages, createReviews, addonMock };
