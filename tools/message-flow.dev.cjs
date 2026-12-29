"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  assert = require("node:assert/strict"),
  { AxeBuilder } = require("@axe-core/playwright"),
  design = require("../design_system.js");
const messageHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Synthetic message</title><style>body{font:16px/1.5 system-ui;background:#e2e8f0;color:#17243a;padding:16px;margin:0}a{color:#075985}button,section,header,footer{font-size:4px!important;color:#e2e8f0!important;background:#e2e8f0!important}h1{font-size:22px}</style></head><body><main><h1>Synthetic message</h1><p><a id="message-link" href="https://destination.example.invalid/path?test=1">destination.example.invalid</a></p><button id="outside">Outside</button></main></body></html>';
async function injection(catalog, scheme, density) {
  let captured;
  const resolved = design.resolve({thundyDensity:density}, {}, scheme === "dark"),
    theme = {
      scheme,
      css:
        Object.entries(resolved.colors)
          .map(([k, v]) => k + ":" + v)
          .join(";") +
        ";color-scheme:" +
        scheme +
        ";",
    };
  const context = vm.createContext({
    timeOfClickProtection: true,
    msg: (key) => catalog[key]?.message || key,
    ThundyTheme: { snapshot: async () => theme },
    browser: {
      scripting: {
        executeScript: async ({ func, args }) => {
          captured = { source: func.toString(), args };
        },
      },
    },
  });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../message_ui.js"), "utf8"),
    context,
  );
  await vm.runInContext("injectTimeOfClickProtection(1, [], 42)", context);
  return JSON.parse(JSON.stringify(captured));
}
async function prepareMessage(page, c, catalog) {
  const payload = await injection(catalog, c.scheme, c.density);
  const context = vm.createContext({URL, Date});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../provider_results.js"),"utf8")+"\n"+fs.readFileSync(path.join(__dirname,"../analysis_status.js"),"utf8") + "\nglobalThis.analysis=ThundyAnalysis;", context);
  await page.evaluate(({source, labels, theme, inlineProviderIds}) => {
    document.documentElement.dataset.thundyAnalysisMessage = "42";
    const rows = [
      {provider:"hybridanalysis",resource:"attachment:1.2",scope:"report",responses:1,state:"checked",verdict:"none",source:"remote"},
      {provider:"virustotal",resource:"attachment:1.3",scope:"hash",responses:1,state:"checked",verdict:"none",source:"cache"},
      {provider:"urlhaus",resource:"link:0",scope:"domain",responses:1,state:"checked",verdict:"none",source:"remote"},
      {provider:"abuseipdb",resource:"message",scope:"ip",state:"failed",verdict:"malicious",source:"stored",responses:1,failures:1},
      {provider:"urlscan",resource:"link:1",scope:"url",responses:1,state:"submitted",verdict:"unknown",source:"remote"}
    ];
    (0,eval)("("+source+")")({messageId:42,inlineProviderIds:inlineProviderIds ?? rows.map(row=>row.provider),scanJob:{id:"synthetic-job",state:"completed",completed:2,total:2,manualAllowed:true},local:{state:"checked",score:0},rows,attachmentActions:true,inlineAttachmentLabels:{"attachment:1.2":"same.txt","attachment:1.3":"same.txt"},resourceLabels:{"attachment:1.2":"same.txt (1.2)","attachment:1.3":"same.txt (1.3)","link:0":"https://first.invalid/path","link:1":"https://second.invalid/path"}},labels,theme,{surface:"message"});
  }, {source:context.analysis.render.toString(),labels:context.analysis.labels(key=>catalog[key]?.message||key),inlineProviderIds:c.inlineProviderIds,theme:Object.entries(design.resolve({thundyDensity:c.density}, {}, c.scheme === "dark").colors).map(([k,v])=>k+":"+v).join(";")+";"});

  await page.evaluate(
    ({ source, args, lang }) => {
      document.documentElement.lang = lang;
      const old = browser.runtime.sendMessage;
      Object.assign(uiTest, {
        calls: [],
        openSucceeds: false,
        checkStatus: "MALICIOUS",
        deferCheck: false,
      });
      browser.runtime.sendMessage = async (request) => {
        uiTest.calls.push({ ...request });
        if (request.action === "getUiTheme") return null;
        if (request.action === "startAttachmentDownload") return {success:true,dialog:true};
        if (request.action === "checkLinkState") {
          if (uiTest.deferCheck)
            await new Promise((resolve) => {
              uiTest.resolveCheck = resolve;
            });
          return {
            status: uiTest.checkStatus,
            score: uiTest.localScore ?? (uiTest.checkStatus === "CLEAN" ? 0 : 72),
            local: {state:"checked",score:uiTest.localScore ?? (uiTest.checkStatus === "CLEAN" ? 0 : 72),reasons:[]},
            reasons: [],
            auditSaved: true,
            ...(uiTest.checkMetadata ? {check:uiTest.checkMetadata} : {}),
            ...(uiTest.checkSettingsActions ? {settingsActions:uiTest.checkSettingsActions} : {}),
          };
        }
        if (request.action === "openScanSettings") return {success:true};
        if (request.action === "openCheckedLink")
          return { success: uiTest.openSucceeds };
        return old(request);
      };
      // The function is serialized from the repository's actual executeScript
      // request, matching the Thunderbird injection boundary, not a duplicate UI.
      (0, eval)("(" + source + ")")(...args);
    },
    { ...payload, lang: c.lang },
  );
}
async function checkMessage(page, c, tags) {
  assert.equal(await page.locator('body').getAttribute('data-thundy-analysis-view'),'simple');
  const progress = page.locator('#thundy-scan-progress');
  assert.equal(await progress.evaluate(host => host === document.body.firstElementChild),true);
  assert.equal(await progress.getByRole('progressbar').getAttribute('aria-valuenow'),'2');
  assert.equal(await progress.locator('.thundy-surface').getAttribute('data-state'),'pending');
  assert.equal(await progress.locator('.finding-badge').getAttribute('data-finding'),'malicious');
  const sticky = await progress.evaluate(host => {
    const spacer = document.createElement('div');
    spacer.style.height = '150vh';
    document.body.append(spacer);
    document.scrollingElement.scrollTop = 300;
    const result = Math.abs(host.getBoundingClientRect().top) <= 1;
    document.scrollingElement.scrollTop = 0;
    spacer.remove();
    return result;
  });
  assert.equal(sticky,true,'scan indicator stays at the top while the message scrolls');
  await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.id = 'thundy-focus-probe';
    probe.style.cssText = 'padding-block:80vh';
    const first = document.createElement('button');
    first.textContent = 'Previous focus target';
    const next = document.createElement('button');
    next.textContent = 'Next focus target';
    probe.append(first, next);
    document.body.append(probe);
    document.scrollingElement.scrollTop = first.offsetTop - 8;
    next.focus({preventScroll:true});
  });
  await page.keyboard.press('Shift+Tab');
  assert.equal(await progress.evaluate(host => {
    const probe = document.getElementById('thundy-focus-probe');
    const target = probe.firstElementChild;
    const clear = document.activeElement === target && target.getBoundingClientRect().top >= host.getBoundingClientRect().bottom;
    probe.remove();
    document.scrollingElement.scrollTop = 0;
    return clear;
  }),true,'reverse tab navigation scrolls focused controls clear of the indicator');
  const inspection = page.locator('#thundy-analysis-status [data-key="inline-inspection"]');
  assert.equal(await inspection.evaluate(el=>el.open),false);
  const saves = page.locator('#thundy-analysis-status .inline-attachments button');
  assert.equal(await saves.count(),2);
  assert.equal(await saves.first().isVisible(),true);
  assert.ok((await saves.first().getAttribute('aria-label')).endsWith('same.txt (1.2)'));
  assert.ok((await saves.last().getAttribute('aria-label')).endsWith('same.txt (1.3)'));
  assert.equal(await saves.last().evaluate(button=>getComputedStyle(button).minHeight),c.density === 'compact' ? '36px' : '44px');
  await saves.last().press('Enter');
  assert.deepEqual(await page.evaluate(()=>uiTest.calls.filter(request=>request.action==='startAttachmentDownload')),
    [{action:'startAttachmentDownload',messageId:42,partName:'1.3'}]);
  await inspection.locator(':scope > summary').press('Enter');
  await page.locator('#thundy-analysis-status [data-focus-key="view-switch"]').click();
  const sources = page.locator("#thundy-analysis-status .card:not(.finding-card):visible");
  assert.equal(await sources.evaluate(el=>getComputedStyle(el).fontSize),"14px");
  assert.equal(await sources.evaluate(el=>getComputedStyle(el).backgroundColor),c.scheme === "dark" ? "rgb(25, 37, 50)" : "rgb(255, 255, 255)");
  for (const brand of ["Hybrid Analysis","VirusTotal","URLhaus","AbuseIPDB","urlscan.io"])
    assert.ok((await sources.innerText()).includes(brand));
  const sourceAxe = await new AxeBuilder({page}).include("#thundy-analysis-status").include("#thundy-scan-progress").withTags(tags).analyze();
  assert.deepEqual(sourceAxe.violations,[]);

  const link = page.locator("#message-link"),
    dialog = page.locator("#thundy-link-dialog"),
    proceed = dialog.locator("button.primary"),
    cancel = dialog.locator("footer button").first();
  const open = async () => {
    await link.click();
    await proceed.waitFor();
  };
  const focused = () =>
    page.evaluate(
      () =>
        document.getElementById("thundy-link-dialog")?.shadowRoot.activeElement
          ?.tagName,
    );
  await open();
  assert.equal(await dialog.locator('.local-score').isVisible(),true,'local score is visible without expert mode');
  assert.ok((await dialog.locator('.local-score').textContent()).includes('72 / 100'));
  assert.equal(await dialog.getAttribute("role"), "alertdialog");
  assert.ok((await dialog.getAttribute("aria-label")).includes("Thundy AV"));
  assert.equal(await focused(), "BUTTON");
  assert.equal(
    await dialog
      .locator(".dialog")
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    c.scheme === "dark" ? "rgb(25, 37, 50)" : "rgb(255, 255, 255)",
    "email styles escaped the shadow boundary",
  );
  const axe = await new AxeBuilder({ page })
    .include("#thundy-link-dialog")
    .withTags(tags)
    .analyze();
  assert.deepEqual(
    axe.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
    "message dialog accessibility",
  );
  const bounds = await dialog.locator(".dialog").boundingBox();
  assert.ok(
    bounds.width >= 250 && bounds.x >= 0 && bounds.x + bounds.width <= c.width,
    "dialog width contract",
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(await focused(), "SUMMARY");
  await page.keyboard.press("Tab");
  assert.equal(await focused(), "BUTTON");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "message-link",
  );
  assert.equal(
    await page.evaluate(
      () =>
        uiTest.calls.filter((c) => c.action === "cancelLinkInteraction").at(-1)
          .reason,
    ),
    "escape",
  );
  // Result meanings remain separate: a clean provider result is not a guarantee,
  // unknown results keep their warning presentation, and middle-click is intercepted.
  await page.evaluate(() => (uiTest.checkStatus = "CLEAN"));
  await link.focus();
  await page.keyboard.press("Enter");
  await proceed.waitFor();
  assert.equal(
    await proceed.evaluate((el) => el.classList.contains("warning")),
    false,
  );
  await cancel.click();
  await dialog.waitFor({ state: "detached" });
  await page.evaluate(() => {
    uiTest.checkStatus = "UNKNOWN";
    uiTest.checkSettingsActions = [
      {code:"EXTERNAL_ANALYSIS_DISABLED"},
      {code:"HOST_PERMISSION_MISSING",provider:"urlscan"},
      {code:"PROVIDER_UNCONFIGURED",provider:"hybridanalysis"}
    ];
  });
  await link.click({ button: "middle" });
  await proceed.waitFor();
  assert.equal(await dialog.locator(".result.unknown").count(), 1);
  const noResults = await page.evaluate(() => browser.i18n.getMessage("linkNoScanResults"));
  await dialog.locator(".scan-summary").getByText(noResults,{exact:true}).waitFor();
  for (const [section,provider] of [["privacy",null],["providers","urlscan"],["providers","hybridanalysis"]]) {
    await dialog.locator(`[data-review-focus="scan-settings:${provider || section}"]`).press("Enter");
    const request = await page.evaluate(() => uiTest.calls.filter(c=>c.action==="openScanSettings").at(-1));
    assert.deepEqual(request,{action:"openScanSettings",section,...(provider ? {provider} : {})});
  }
  await cancel.click();
  await dialog.waitFor({ state: "detached" });
  await page.evaluate(() => {
    uiTest.checkStatus = "MALICIOUS";
    delete uiTest.checkSettingsActions;
  });
  // A failed asynchronous opening must retain a keyboard-operable retry/cancel UI.
  await open();
  await proceed.click();
  await dialog.locator(".error").filter({ hasText: /./ }).waitFor();
  assert.equal(
    await focused(),
    "BUTTON",
    "focus lost after asynchronous opening failure",
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
  // Retry uses the same interaction and original destination, without a direct navigation.
  await open();
  await proceed.click();
  await dialog.locator(".error").filter({ hasText: /./ }).waitFor();
  await page.evaluate(() => (uiTest.openSucceeds = true));
  await proceed.click();
  await dialog.waitFor({ state: "detached" });
  const calls = await page.evaluate(() => uiTest.calls),
    attempts = calls.filter((v) => v.action === "openCheckedLink"),
    last = attempts.at(-1);
  assert.equal(attempts.at(-2).interactionId, last.interactionId);
  assert.equal(attempts.at(-2).url, last.url);
  assert.equal(last.messageId, 42);
  assert.ok(
    !calls.some(
      (v) =>
        v.action === "cancelLinkInteraction" &&
        v.interactionId === last.interactionId,
    ),
    "successful opening was also cancelled",
  );
  // Cancelling while checking cannot be undone by a late response.
  await page.evaluate(() => {
    uiTest.deferCheck = true;
    uiTest.openSucceeds = false;
  });
  await link.click();
  await cancel.waitFor();
  await cancel.click();
  await page.evaluate(() => uiTest.resolveCheck());
  await dialog.waitFor({ state: "detached" });
  // A changed message link must never open the previously assessed destination.
  await page.evaluate(() => (uiTest.deferCheck = false));
  await open();
  const count = await page.evaluate(
    () => uiTest.calls.filter((v) => v.action === "openCheckedLink").length,
  );
  await link.evaluate((el) => (el.href = "https://changed.example.invalid/"));
  await proceed.click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(
    await page.evaluate(
      () => uiTest.calls.filter((v) => v.action === "openCheckedLink").length,
    ),
    count,
  );
  assert.equal(
    await page.evaluate(
      () =>
        uiTest.calls.filter((v) => v.action === "cancelLinkInteraction").at(-1)
          .reason,
    ),
    "destination_changed",
  );
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    "rgb(226, 232, 240)",
    "message appearance changed",
  );
  await link.evaluate(el => el.href = 'https://destination.example.invalid/path?test=1');
  await page.evaluate(() => { uiTest.checkStatus = 'CLEAN'; uiTest.checkMetadata = {origin:'stored',outcome:'failed',attemptedAt:100,observedAt:1}; });
  await open();
  assert.equal(await dialog.locator('.result.unknown').count(), 1, 'stored clean result must not look fresh');
  const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, '../_locales', c.lang, 'messages.json')));
  const text = await dialog.locator('.dialog').textContent();
  assert.ok(text.includes(catalog.checkOrigin_stored.message));
  assert.ok(text.includes(catalog.checkOutcome_failed.message));
  await cancel.click();
  for(const score of [0,40,100]){
    await page.evaluate(value=>{uiTest.localScore=value;uiTest.checkStatus='UNKNOWN';uiTest.checkMetadata={origin:'none',outcome:'disabled'};},score);
    await open();assert.equal(await dialog.locator('.local-score').isVisible(),true);
    assert.ok((await dialog.locator('.local-score').textContent()).includes(score+' / 100'));
    assert.ok(!(await dialog.locator('.result').textContent()).includes(catalog.analysisSimpleIncomplete.message));
    await cancel.click();await dialog.waitFor({state:'detached'});
  }
  return {
    rulesPassed: axe.passes.length,
    incomplete: axe.incomplete.map((r) => ({
      id: r.id,
      targets: r.nodes.map((n) => n.target),
    })),
    messageFlows: [
      "keyboard-link",
      "clean-result",
      "unknown-middle-click",
      "escape",
      "opening-failure",
      "retry",
      "cancel-while-checking",
      "destination-change",
      "stored-clean-request-failed",
    ],
  };
}
module.exports = { messageHtml, prepareMessage, checkMessage };
