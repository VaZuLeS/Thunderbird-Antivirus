"use strict";
const fs = require("node:fs"),
  path = require("node:path"),
  http = require("node:http"),
  assert = require("node:assert/strict"),
  { execFileSync } = require("node:child_process");
const { chromium } = require("playwright"),
  { AxeBuilder } = require("@axe-core/playwright"),
  { languages, createReviews, addonMock } = require("./ui-fixtures.dev.cjs");
const { locales, catalogFile } = require("../scripts/locale-catalogs.js");
const addonLanguages = Object.keys(locales);
const {
  messageHtml,
  prepareMessage,
  checkMessage,
} = require("./message-flow.dev.cjs");
const root = path.resolve(__dirname, ".."),
  addonFiles = [
    "api_debug.html",
    "options.html",
    "onboarding.html",
    "enterprise_setup.html",
    "audit.html",
    "privacy.html",
    "popup.html",
  ],
  tags = [
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
    "wcag22aa",
    "best-practice",
  ];
function options(args) {
  const o = { matrix: "full", out: path.join(root, ".audit/ui") };
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i]?.slice(2);
    if (
      !args[i]?.startsWith("--") ||
      !["matrix", "out", "browser", "lang", "view", "zoom"].includes(key) ||
      !args[i + 1] ||
      Object.hasOwn(o, "provided-" + key)
    )
      throw Error("UI_ARGUMENT_INVALID");
    o[key] = args[i + 1];
    o["provided-" + key] = true;
  }
  if (!["smoke", "full"].includes(o.matrix)) throw Error("UI_MATRIX_INVALID");
  if (o.lang !== undefined && !(addonFiles.includes(o.view) ? addonLanguages : languages).includes(o.lang))
    throw Error("UI_LANGUAGE_INVALID");
  o.zoom = o.zoom === undefined ? 1 : Number(o.zoom);
  if (![1, 2].includes(o.zoom)) throw Error("UI_ZOOM_INVALID");
  o.out = path.resolve(o.out);
  return o;
}
function startServer(reviews) {
  const allowed = new Set(
    require("../scripts/verify-package.js").ALLOWED_FILES,
  );
  for (const name of fs.readdirSync(path.join(root, "img")))
    if (/\.png$/.test(name)) allowed.add("img/" + name);
  return http.createServer((req, res) => {
    const p = new URL(req.url, "http://localhost").pathname;
    const review = reviews.pages.get(p);
    if (review !== undefined) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(review);
    }
    if (p === "/message-fixture") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.end(messageHtml);
    }
    const file = p.slice(1);
    if (!allowed.has(file)) {
      res.statusCode = 404;
      return res.end("Not found");
    }
    const types = {
      ".js": "text/javascript",
      ".css": "text/css",
      ".json": "application/json",
      ".png": "image/png",
      ".html": "text/html; charset=utf-8",
    };
    res.setHeader("Content-Type", types[path.extname(file)] || "text/plain");
    res.end(fs.readFileSync(path.join(root, file)));
  });
}
function matrix(o, kinds) {
  const cases = [],
    langs = o.lang ? [o.lang] : o.matrix === "smoke" ? ["en", "de"] : addonFiles.includes(o.view) ? addonLanguages : languages;
  for (const kind of kinds)
    for (const lang of langs)
      for (const state of o.matrix === "smoke" ? ["full"] : ["full", "empty"])
        for (const width of o.matrix === "smoke" ? [360] : [320, 1280])
          for (const scheme of o.matrix === "smoke"
            ? ["dark"]
            : ["light", "dark"])
            cases.push({
              id: `review-${kind}-${state}-${lang}-${width}-${scheme}`,
              kind: "review",
              view: kind,
              url: `/review/${kind}/${state}/${lang}`,
              lang,
              state,
              width,
              scheme,
            });
  for (const file of addonFiles)
    for (const lang of langs)
      for (const width of o.matrix === "smoke" ? [360] : [320, 1280])
        for (const scheme of o.matrix === "smoke"
          ? ["dark"]
          : ["light", "dark"])
          for(const density of file==="api_debug.html"?["comfortable","compact"]:[undefined])
          cases.push({
            id: `addon-${file}-${lang}-${file === "popup.html" ? Math.max(600, width) : width}-${scheme}${density?"-"+density:""}`,
            kind: "addon",
            view: file,
            density,
            url: "/" + file,
            lang,
            width: file === "popup.html" ? Math.max(600, width) : width,
            scheme,
          });
  for (const lang of langs)
    for (const width of o.matrix === "smoke" ? [360] : [320, 1280])
      for (const scheme of o.matrix === "smoke"
        ? ["dark"]
        : ["light", "dark"]) {
        for (const file of ["popup.html", "audit.html", "api_debug.html"])
          for(const density of file==="api_debug.html"?["comfortable","compact"]:[undefined])
          cases.push({
            id: `addon-${file}-populated-${lang}-${file === "popup.html" ? Math.max(600, width) : width}-${scheme}${density?"-"+density:""}`,
            kind: "addon",
            view: file,
            density,
            url: "/" + file,
            lang,
            width: file === "popup.html" ? Math.max(600, width) : width,
            scheme,
            populated: true,
          });
        for (const density of ["comfortable","compact"]) cases.push({
          id: `message-${lang}-${width}-${scheme}-${density}`,
          density,
          kind: "message",
          view: "message",
          url: "/message-fixture",
          lang,
          width,
          scheme,
        });
      }
  // Dedicated state matrices exercise the real page scripts with synthetic APIs.
  for (const file of ['security.html','source_export.html','hybrid_report.html','attachment_download.html'])
    for (const lang of langs)
      for (const width of o.matrix === 'smoke' ? [360] : [320,1280])
        for (const scheme of o.matrix === 'smoke' ? ['dark'] : ['light','dark'])
          for (const density of ['comfortable','compact'])
            for (const scenario of file === 'security.html' ? ['ready','pending','failed','expired','opened'] : file === 'hybrid_report.html' ? ['ready','unavailable'] : file === 'attachment_download.html' ? ['ready','blocked'] : ['empty','ready','pending','unavailable','changed','saved','failed'])
              cases.push({id:`addon-${file}-${scenario}-${lang}-${width}-${scheme}-${density}`,kind:'addon',view:file,
                url:'/'+file+(file === 'security.html' ? '?approval=synthetic-challenge' : ['hybrid_report.html','attachment_download.html'].includes(file) ? '#12345678-1234-4234-8234-123456789abc' : '?messageId=42&contextToken=synthetic-context'),
                lang,width,scheme,density,scenario});
  for (const lang of langs)
    for (const width of o.matrix === 'smoke' ? [360] : [320,1280])
      for (const scheme of o.matrix === 'smoke' ? ['dark'] : ['light','dark'])
        for (const scenario of ['retry','recovered'])
          cases.push({id:`addon-link_review.html-${scenario}-${lang}-${width}-${scheme}`,kind:'addon',
            view:'link_review.html',url:'/link_review.html#synthetic-review',lang,width,scheme,scenario});
  const selected = (o.view ? cases.filter((c) => c.view === o.view) : cases).filter(c => o.zoom === 1 || c.width >= 600);
  if (selected.length === 0) throw Error("UI_VIEW_INVALID");
  return selected;
}
async function ready(page, c) {
  await page.waitForFunction(
    (lang) => document.documentElement.lang === lang,
    c.lang,
  );
  if (c.kind === "addon") {
    if (c.view === 'security.html')
      await page.waitForFunction(() => document.getElementById('destination').textContent || document.getElementById('approvalForm').hidden);
    if (c.view === 'link_review.html')
      await page.locator('#review-services button[data-provider]').waitFor();
    if (c.view === "options.html")
      await page
        .locator('[name="appearance"]')
        .first()
        .waitFor({ state: "attached" });
    if (c.view === "enterprise_setup.html")
      await page.waitForFunction(
        () => !document.getElementById("profileSave").disabled,
      );
    if (c.view === "onboarding.html")
      await page.waitForFunction(
        () => !document.getElementById("next").disabled,
      );
    if (c.view === "popup.html" && c.populated) {
      await page.locator('#thundy-analysis-status [data-focus-key="view-switch"]').waitFor();
      assert.equal(await page.locator('body').getAttribute('data-thundy-analysis-view'),'simple');
      await page.locator('#thundy-analysis-status [data-focus-key="view-switch"]').click();
      await page.locator("#hybrid_analysis_api_content .card").waitFor();
    }
    if (c.view === "audit.html")
      await page.waitForFunction(
        () => document.getElementById("auditJson").disabled === false,
      );
  }
}
async function checks(page, c) {
  const overflow = await page.evaluate(() => {
    const root=document.documentElement;
    return {excess:root.scrollWidth-root.clientWidth,offenders:[...document.querySelectorAll('body *')].map(el=>({tag:el.tagName,id:el.id,className:typeof el.className==='string'?el.className:'',right:Math.round(el.getBoundingClientRect().right),width:Math.round(el.getBoundingClientRect().width)})).filter(el=>el.right>root.clientWidth+1).slice(-12)};
  });
  assert.ok(overflow.excess<=0, 'horizontal page overflow: '+JSON.stringify(overflow));
  const theme = await page.evaluate(
    () => getComputedStyle(document.body).backgroundColor,
  );
  if (c.kind !== "message")
    assert.equal(
      theme,
      c.scheme === "dark" ? "rgb(16, 24, 33)" : "rgb(245, 247, 250)",
      "system theme",
    );
  if (c.kind === "message") return {};
  const axe = await new AxeBuilder({ page }).withTags(tags).analyze();
  if (axe.violations.length) {
    const error = new Error("UI_ACCESSIBILITY_VIOLATIONS");
    error.violations = axe.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.helpUrl,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    }));
    throw error;
  }
  return {
    rulesPassed: axe.passes.length,
    incomplete: axe.incomplete.map((r) => ({
      id: r.id,
      targets: r.nodes.map((n) => n.target),
    })),
  };
}
async function interaction(page, c) {
  if (c.kind === "message") return;
  if (c.kind === "review") {
    const summary = page.locator(".review-appearance>summary");
    await summary.focus();
    await page.keyboard.press("Enter");
    const light = page.locator('[name="review-theme"][value="light"]');
    await light.focus();
    await page.keyboard.press("Space");
    assert.equal(await light.isChecked(), true, "keyboard theme selection");
    await page.keyboard.press("ArrowRight");
    assert.equal(
      await page.locator('[name="review-theme"][value="dark"]').isChecked(),
      true,
      "keyboard radio navigation",
    );
    await page.locator('[name="review-accent"][value="violet"]').check();
    await page.locator('[name="review-density"][value="compact"]').check();
    assert.equal(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
      "rgb(16, 24, 33)",
      "explicit theme",
    );
    await summary.click();
    const download = page.locator("#download");
    if (await download.count()) {
      const read = async () => {
        const waiting = page.waitForEvent("download");
        await download.click();
        const file = await (await waiting).path();
        return JSON.parse(fs.readFileSync(file, "utf8"));
      };
      const before = await read(),
        search = page.locator("#query,#search");
      if (await search.count()) await search.first().fill("synthetic-no-match");
      assert.deepEqual(
        await read(),
        before,
        "complete export changed after filter",
      );
    }
  } else if (c.view === 'link_review.html') {
    const send = page.locator('#review-services button[data-provider]');
    const recheck = page.locator('#review-recheck');
    const back = page.locator('#review-return');
    const dialog = page.locator('dialog');
    await send.press('Enter');
    await dialog.waitFor();
    assert.equal(await dialog.locator('button').first().evaluate(el=>el===document.activeElement),true);
    await dialog.locator('button').last().press('Enter');
    await recheck.waitFor();
    assert.equal(await send.isDisabled(),true);
    assert.equal(await recheck.evaluate(el=>el===document.activeElement),true);
    await recheck.press('Enter');
    if (c.scenario === 'retry') {
      await page.waitForFunction(() => document.activeElement?.dataset.provider === 'urlscan');
      assert.equal(await page.evaluate(()=>uiTest.linkSubmissions),1);
      await send.press('Enter');
      await dialog.locator('#thundy-transfer-duplicate-warning').waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      await page.waitForFunction(() => document.activeElement?.dataset.provider === 'urlscan');
      assert.equal(await page.evaluate(()=>uiTest.linkSubmissions),1);
      await send.press('Enter');
      await dialog.locator('button').last().press('Enter');
    }
    await page.waitForFunction(() => document.activeElement?.id === 'review-return');
    assert.equal(await page.evaluate(()=>uiTest.linkSubmissions),c.scenario === 'retry' ? 2 : 1);
    await back.press('Enter');
    assert.equal(await page.evaluate(()=>uiTest.linkReturned),true);
  } else if (c.view === 'attachment_download.html') {
    await page.locator('#attachmentDecision').waitFor();
    assert.equal(await page.locator('#attachmentName').textContent(),'fixture.pdf');
    assert.equal(await page.locator('#attachmentSaveForm').isVisible(),c.scenario!=='blocked');
    assert.equal(await page.locator('#attachmentCancel').evaluate(el=>el===document.activeElement),true);
    if (c.scenario === 'blocked') {
      assert.equal(await page.locator('#attachmentConfirm').isVisible(),false);
      await page.locator('#attachmentRefresh').press('Enter');
      await page.locator('#attachmentConfirm').waitFor();
      assert.equal(await page.locator('#attachmentScore').textContent(),'12 / 100');
      assert.equal(await page.locator('#attachmentRefresh').evaluate(el=>el===document.activeElement),true);
      assert.equal(await page.evaluate(()=>uiTest.attachmentRefreshes),1);
      assert.equal(await page.evaluate(()=>uiTest.attachmentSaves || 0),0);
    } else {
      await page.locator('#attachmentConfirm').press('Enter');
      await page.waitForFunction(()=>uiTest.attachmentSaves===1);
    }
  } else if (c.view === 'hybrid_report.html') {
    await page.waitForFunction(()=>!document.getElementById('hybridReportFilters').hidden || !!document.getElementById('hybridReportStatus').textContent);
    if(c.scenario==='unavailable')assert.equal(await page.locator('#hybridReportContent').textContent(),'');
    else {
      assert.equal(await page.locator('#hybridReportSelect option').count(),2);
      assert.ok((await page.locator('#hybridReportOverview').textContent()).includes('?value=1#fragment'));
      const comparison = page.locator('#hybridReportComparison');
      await comparison.locator('summary').press('Enter');
      await comparison.locator('button[data-run="1"]').press('Enter');
      assert.equal(await page.locator('#hybridReportSelect').inputValue(),'1');
      assert.equal(await page.locator('#hybridReportOverview h2').evaluate(el=>el===document.activeElement),true);
      assert.ok((await page.locator('.report-explanation').textContent()).includes('90'));
      await page.locator('#hybridReportSearch').fill('indicator-1');
      assert.ok((await page.locator('#hybridReportContent').textContent()).includes('indicator-1.invalid'));
      assert.equal(await page.locator('#hybridReportContent a').count(),0);
      await page.locator('#hybridReportSearch').focus();await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(()=>uiTest.reportReads),1);
      await page.locator('#hybridReportSearch').fill('');
    }
  } else if (c.view === 'api_debug.html') {
    const catalog=JSON.parse(fs.readFileSync(path.join(root,catalogFile(c.lang))));
    await page.waitForFunction(()=>!!document.getElementById('diagStatus').textContent);
    if(c.populated){
      await page.locator('#diagRuns button').waitFor();
      await page.locator('#diagPause').focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#diagPause').textContent(),catalog.diagResume.message);
      await page.locator('#diagProvider').selectOption('urlscan');assert.equal(await page.locator('#diagRuns button').count(),0);
      await page.locator('#diagReset').click();assert.equal(await page.locator('#diagRuns button').count(),1);
      await page.locator('#diagRuns button').focus();await page.keyboard.press('Enter');
      await page.locator('#diagContent summary').first().focus();await page.keyboard.press('Enter');
      assert.equal(await page.locator('#diagContent details').first().getAttribute('open'),'');
      await page.locator('#diagExport').click();await page.waitForFunction(()=>uiTest.downloads.length===1);
      await page.locator('#diagClear').click();assert.equal(await page.locator('#diagRuns button').count(),0);
    }else{assert.equal(await page.locator('#diagStatus').textContent(),catalog.diagOff.message);assert.equal(await page.locator('#diagExport').isDisabled(),true);}
    assert.equal(await page.evaluate(()=>uiTest.permissionRequests),0);
  } else if (c.view === 'security.html') {
    const catalog=JSON.parse(fs.readFileSync(path.join(root,catalogFile(c.lang))));
    if(c.scenario === 'expired') {
      assert.equal(await page.locator('#approvalForm').isVisible(),false);
      assert.equal(await page.locator('#status').textContent(),catalog.securityExpired.message);
      assert.equal(await page.locator('#status').evaluate(el=>el===document.activeElement),true);
    } else {
      assert.ok((await page.locator('#destination').textContent()).startsWith('https://controlled.example.invalid/'));
      assert.equal(await page.locator('#approvalScore').textContent(),'72/100');
      assert.equal(await page.locator('#approvalLocalScore').textContent(),'36/100');
      await page.locator('#confirmed').focus();await page.keyboard.press('Space');
      assert.equal(await page.locator('#confirmed').isChecked(),true);
      await page.keyboard.press('Tab');assert.equal(await page.locator('#password').evaluate(el=>el===document.activeElement),true);
      if(c.scenario !== 'ready') {
        await page.locator('#password').fill('synthetic-secret-canary');
        await page.keyboard.press('Tab');await page.keyboard.press('Enter');
        await page.waitForFunction(()=>uiTest.approvals===1);
        assert.equal(await page.locator('#password').inputValue(),'');
        if(c.scenario === 'pending') {
          assert.equal(await page.locator('#approvalForm button').isDisabled(),true);
          await page.evaluate(()=>uiTest.finishApproval());
        }
        const expected=c.scenario==='failed' ? catalog.securityExpired.message : catalog.securityOpened.message;
        await page.waitForFunction(text=>document.getElementById('status').textContent===text,expected);
        assert.equal(await page.locator('#approvalForm').isVisible(),false);
        assert.equal(await page.locator('#status').evaluate(el=>el===document.activeElement),true);
        assert.ok(!(await page.locator('body').textContent()).includes('synthetic-secret-canary'));
      }
    }
    assert.equal(await page.evaluate(()=>uiTest.permissionRequests),0);
  } else if (c.view === 'source_export.html') {
    assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
    if(c.scenario !== 'empty') {
      await page.locator('#sourceExportPreview').focus();await page.keyboard.press('Enter');
      if(c.scenario === 'pending') {
        await page.waitForFunction(()=>typeof uiTest.finishSource==='function');
        assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
        await page.evaluate(()=>uiTest.finishSource());
      }
      if(c.scenario === 'unavailable') {
        await page.waitForFunction(()=>!!document.getElementById('sourceExportStatus').textContent);
        assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
      } else {
        await page.locator('#sourceExportContent').waitFor({state:'visible'});
        assert.equal(await page.locator('#sourceExportContent').evaluate(el=>el===document.activeElement),true);
        const report=JSON.parse(await page.locator('#sourceExportContent').textContent());
        assert.equal(report.authenticatedSource,false);
        assert.ok(!JSON.stringify(report).includes('synthetic-context'));
        if(c.scenario==='changed') {
          await page.evaluate(()=>uiTest.notify({action:'memoryCachesCleared'}));
          assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
          assert.equal(await page.locator('#sourceExportContent').isVisible(),false);
        } else if(['saved','failed'].includes(c.scenario)) {
          await page.locator('#sourceExportSave').focus();await page.keyboard.press('Enter');
          if(c.scenario==='failed') {
            await page.waitForFunction(()=>document.getElementById('sourceExportContent').hidden);
            assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
            assert.equal(await page.evaluate(()=>uiTest.downloads.length),0);
          } else {
            await page.waitForFunction(()=>typeof uiTest.finishDownload==='function');
            assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
            // Hold the download until the disabled style is painted. Observe the
            // exact re-enable transition instead of sampling it after a delay.
            await page.locator('#sourceExportSave').evaluate(async el=>{await Promise.all(el.getAnimations().map(animation=>animation.finished));});
            await page.evaluate(()=>{const button=document.getElementById('sourceExportSave');const observer=new MutationObserver(()=>{if(!button.disabled){uiTest.opacityAfterSave=getComputedStyle(button).opacity;observer.disconnect();}});observer.observe(button,{attributes:true,attributeFilter:['disabled']});uiTest.finishDownload();});
            await page.waitForFunction(()=>uiTest.opacityAfterSave!==undefined);
            assert.equal(await page.evaluate(()=>uiTest.opacityAfterSave),'1','Enabled export button must immediately have full text contrast');
            assert.equal(await page.locator('#sourceExportSave').isDisabled(),false);
            assert.deepEqual(JSON.parse(await page.evaluate(()=>uiTest.downloads[0].content)),report);
          }
        } else {
          await page.locator('#sourceExportCancel').focus();await page.keyboard.press('Enter');
          assert.equal(await page.locator('#sourceExportPreview').evaluate(el=>el===document.activeElement),true);
          assert.equal(await page.locator('#sourceExportSave').isDisabled(),true);
        }
      }
    }
    assert.equal(await page.evaluate(()=>uiTest.permissionRequests),0);
  } else if (c.view === "options.html") {
    await page.locator('#analysisDisplayForm').waitFor({state:'attached'});
    await page.locator('.settings-sidebar a[href="#appearance"]').press('Enter');
    await page.locator('#analysisDisplayForm').waitFor();
    assert.equal(await page.locator('#appearance > summary').evaluate(el=>el===document.activeElement),true);
    await page.locator('#advanced-link-protection > summary').press('Enter');
    await page.locator('#advanced-attachment-protection > summary').press('Enter');
    const attachmentMode=page.locator('select[data-security="attachmentPolicyMode"]');
    const attachmentThreshold=page.locator('input[data-security="attachmentScoreThreshold"]');
    const attachmentUnknown=page.locator('select[data-security="attachmentUnknownSetting"]');
    assert.equal(await attachmentMode.inputValue(),'off');
    assert.equal(await attachmentThreshold.inputValue(),'70');
    await attachmentMode.selectOption('block');
    await attachmentThreshold.fill('83');
    await attachmentUnknown.selectOption('block');
    const unlimitedEntries = page.locator('[data-security="linkAuditUnlimitedEntries"]');
    const unlimitedDays = page.locator('[data-security="linkAuditUnlimitedDays"]');
    await unlimitedEntries.focus();
    await page.keyboard.press('Space');
    assert.ok(await page.locator('[data-security="linkAuditLimit"]').isDisabled());
    assert.ok(await page.locator('[data-security="linkAuditDays"]').isEnabled());
    await unlimitedDays.check();
    await page.locator('button[data-protection]').click();
    await page.waitForFunction(()=>uiTest.attachmentPolicy?.threshold===83);
    assert.deepEqual(await page.evaluate(()=>uiTest.attachmentPolicy),{mode:'block',threshold:83,unknown:'block'});
    assert.deepEqual(await page.evaluate(()=>uiTest.linkAudit),{maxRecords:null,retentionDays:null});
    await page.locator('#analysisDefaultView').selectOption('expert');
    assert.equal(await page.locator('#settingsDirty').evaluate(el=>el.hidden),true,'display preferences marked unrelated settings as unsaved');
    await page.locator('#analysisShowHybridDetails').uncheck();
    await page.locator('#analysisDisplayForm button').click();
    await page.waitForFunction(()=>!!document.getElementById('analysisDisplayStatus').textContent);
    assert.equal(await page.locator('#settingsDirty').evaluate(el=>el.hidden),true,'display save left unrelated settings marked unsaved');
    const displayWrite=await page.evaluate(()=>uiTest.writes.find(v=>v.analysisDefaultView==='expert'));
    assert.deepEqual(displayWrite,{analysisDefaultView:'expert',analysisShowHybridDetails:false});
    await page.locator('#apiDebugEnabled').check();
    await page.locator('#apiDebugForm button').click();
    await page.waitForFunction(()=>document.getElementById('apiDebugStatus').textContent.length>0&&!document.getElementById('apiDebugPreview').disabled);
    await page.locator('#apiDebugPreview').focus();await page.keyboard.press('Enter');
    await page.locator('#apiDebugContent').waitFor({state:'visible'});
    assert.equal(await page.locator('#apiDebugContent').evaluate(el=>JSON.parse(el.textContent).kind),'thundy-api-debug');
    assert.equal(await page.locator('#apiDebugContent').evaluate(el=>el===document.activeElement),true);
    await page.locator('#apiDebugEnabled').uncheck();await page.locator('#apiDebugForm button').click();
    await page.waitForFunction(()=>document.getElementById('apiDebugContent').hidden);
    assert.equal(await page.locator('#settingsDirty').evaluate(el=>el.hidden),true);
    const appearanceWriteOffset=await page.evaluate(()=>uiTest.writes.length);
    assert.equal(await page.evaluate(()=>uiTest.permissionRequests),0);
    await page.waitForFunction(
      () => !document.querySelector('[name="appearance"]').disabled,
    );
    for (const accent of ["ocean", "violet", "forest", "amber"]) {
      await page
        .locator(`label:has([name="accent"][value="${accent}"])`)
        .click();
      await page.waitForFunction(
        (a) => document.documentElement.dataset.accent === a,
        accent,
      );
    }
    await page.locator('label:has([name="density"][value="compact"])').click();
    await page.waitForFunction(
      () => document.documentElement.dataset.density === "compact",
    );
    assert.equal(
      await page.locator("#externalAnalysisConsent").isChecked(),
      false,
    );
    assert.equal(
      await page.evaluate(
        (offset) =>
          uiTest.writes.slice(offset).every((p) =>
            Object.keys(p).every((k) =>
              ["thundyAppearance", "thundyAccent", "thundyDensity"].includes(k),
            ),
          ) && uiTest.permissionRequests === 0,
        appearanceWriteOffset,
      ),
      true,
      "appearance changed consent",
    );
    await page.locator('#supportPreview').click();
    await page.locator('#supportContent').waitFor({ state: 'visible' });
    const minimal = JSON.parse(await page.locator('#supportContent').textContent());
    assert.equal(minimal.authenticatedSource, false);
    assert.equal(minimal.configuration, undefined);
    await page.locator('#supportConfiguration').check();
    assert.equal(await page.locator('#supportSave').isDisabled(), true);
    await page.locator('#supportPreview').click();
    await page.waitForFunction(() => !document.getElementById('supportSave').disabled);
    const preview = JSON.parse(await page.locator('#supportContent').textContent());
    assert.equal(preview.configuration.thundyAccent, 'amber');
    assert.ok(!JSON.stringify(preview).includes('apikey'));
    await page.locator('#supportSave').click();
    await page.waitForFunction(() => uiTest.downloads.length === 1);
    assert.deepEqual(JSON.parse(await page.evaluate(() => uiTest.downloads[0].content)), preview);
    assert.equal(await page.evaluate(() => uiTest.permissionRequests), 0);
    const profile = { schemaVersion:1, kind:'thundy-local-settings', appearance:{mode:'light',accent:'forest',density:'comfortable'} };
    await page.locator('#localProfileInput').fill(JSON.stringify({...profile,externalAnalysisConsent:true}));
    await page.locator('#localProfilePreview').click();
    await page.waitForFunction(() => !!document.getElementById('localProfileStatus').textContent);
    assert.equal(await page.locator('#localProfileApply').isDisabled(), true);
    await page.locator('#localProfileFile').setInputFiles({ name:'appearance.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(profile)) });
    await page.waitForFunction(() => document.getElementById('localProfileInput').value.includes('forest'));
    await page.locator('#localProfilePreview').click();
    await page.waitForFunction(() => !document.getElementById('localProfileApply').disabled);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'amber', 'preview wrote settings');
    await page.evaluate(() => uiTest.failSave = true);
    await page.locator('#localProfileApply').click();
    await page.waitForFunction(() => !document.getElementById('localProfileApply').disabled);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'amber', 'failed import changed appearance');
    await page.evaluate(() => uiTest.failSave = false);
    await page.locator('#localProfileApply').click();
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'forest' && document.activeElement.id === 'localProfilePreview');
    await page.locator('#localProfileExport').click();
    await page.waitForFunction(() => uiTest.downloads.length === 2);
    assert.deepEqual(JSON.parse(await page.evaluate(() => uiTest.downloads[1].content)), profile);
    assert.equal(await page.locator('#externalAnalysisConsent').isChecked(), false);
    assert.equal(await page.evaluate(() => uiTest.permissionRequests), 0);
    await page.locator('#localProfileInput').fill(JSON.stringify(profile));
    await page.locator('#localProfilePreview').click();
    await page.waitForFunction(() => !document.getElementById('localProfileApply').disabled);
    await page.locator('label:has([name="accent"][value="violet"])').click();
    await page.locator('#localProfileApply').click();
    await page.waitForFunction(() => !!document.getElementById('localProfileStatus').textContent);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'violet', 'stale preview overwrote newer choice');
    await page.locator('#localProfileDiscard').click();
    assert.equal(await page.locator('#localProfileApply').isDisabled(), true);
    // Export committed protection policy, never unsaved fields or secrets.
    await page.evaluate(()=>browser.storage.local.set({apikey:'PROTECTION_EXPORT_CANARY',externalAnalysisConsent:false,scanningEnabledSenders:['keep@example.invalid'],linkAuditLog:[{id:'retained',outcome:'PENDING'}]}));
    const savedBefore=await page.evaluate(()=>browser.storage.local.get(null));
    const writesBeforeExport=await page.evaluate(()=>uiTest.writes.length);
    await page.locator('#autoScanLinks').check();
    await page.locator('#localProtectionProfileExport').focus();await page.keyboard.press('Enter');
    await page.waitForFunction(()=>uiTest.downloads.length===3);
    const protection=JSON.parse(await page.evaluate(()=>uiTest.downloads[2].content));
    assert.deepEqual(protection,{schemaVersion:2,kind:'thundy-local-protection',protection:{privacyTier:'strict',alwaysManual:false,timeOfClickProtection:true,scanMode:'approvedSenders',autoScanLinks:false}});
    assert.equal(await page.evaluate(()=>uiTest.downloads[2].filename),'thundy-local-protection.json');
    assert.equal(await page.evaluate(()=>uiTest.writes.length),writesBeforeExport);
    assert.deepEqual(await page.evaluate(()=>browser.storage.local.get(null)),savedBefore);
    assert.ok(!JSON.stringify(protection).includes('CANARY'));
    const imported={schemaVersion:2,kind:'thundy-local-protection',protection:{privacyTier:'strict',alwaysManual:true,timeOfClickProtection:true,scanMode:'manual',autoScanLinks:false}};
    await page.locator('#localProfileInput').fill(JSON.stringify(imported));await page.locator('#localProfilePreview').click();
    await page.waitForFunction(()=>!document.getElementById('localProfileApply').disabled);
    assert.deepEqual(await page.evaluate(()=>browser.storage.local.get(null)),savedBefore,'Protection preview changed saved data');
    const catalog=JSON.parse(fs.readFileSync(path.join(root,catalogFile(c.lang))));
    assert.ok((await page.locator('#localProfileDiff').textContent()).includes(catalog.localProfileYes.message));
    await page.evaluate(()=>uiTest.failSave=true);await page.locator('#localProfileApply').click();
    await page.waitForFunction(()=>!document.getElementById('localProfileApply').disabled);
    assert.deepEqual(await page.evaluate(()=>browser.storage.local.get(null)),savedBefore,'Failed protection import changed saved data');
    await page.evaluate(()=>{uiTest.failSave=false;return browser.storage.local.set({autoScanLinks:true});});
    const newerSettings=await page.evaluate(()=>browser.storage.local.get(null));
    await page.locator('#localProfileApply').click();
    await page.waitForFunction(text=>document.getElementById('localProfileStatus').textContent===text,catalog.localProfileChanged.message);
    assert.deepEqual(await page.evaluate(()=>browser.storage.local.get(null)),newerSettings,'Stale protection preview overwrote a newer URL-scan choice');
    await page.evaluate(previous=>Object.hasOwn(previous,'autoScanLinks')?browser.storage.local.set({autoScanLinks:previous.autoScanLinks}):browser.storage.local.remove('autoScanLinks'),savedBefore);
    await page.locator('#localProfilePreview').click();await page.waitForFunction(()=>!document.getElementById('localProfileApply').disabled);
    await page.locator('#localProfileApply').click();
    await page.waitForFunction(()=>document.getElementById('localProfileDiff').hidden);
    const committed=await page.evaluate(()=>browser.storage.local.get(null));
    for(const [key,value] of Object.entries(savedBefore))if(!['privacyTier','alwaysManual','timeOfClickProtection','scanMode','autoScanLinks'].includes(key))assert.deepEqual(committed[key],value);
    for(const [key,value] of Object.entries(imported.protection))assert.equal(committed[key],value);
    const writesBeforeCancel=await page.evaluate(()=>uiTest.writes.length);
    await page.locator('#localProfileInput').fill(JSON.stringify(protection));await page.locator('#localProfilePreview').click();
    await page.waitForFunction(()=>!document.getElementById('localProfileApply').disabled);await page.locator('#localProfileDiscard').click();
    assert.equal(await page.evaluate(()=>uiTest.writes.length),writesBeforeCancel);
    assert.deepEqual(await page.evaluate(()=>browser.storage.local.get(null)),committed);
    assert.equal(await page.evaluate(()=>uiTest.permissionRequests),0);
  } else if (c.view === "enterprise_setup.html") {
    await page.locator("#profileBundle").selectOption("microsoft");
    assert.equal(await page.locator("#profileChanges").isVisible(), true);
    await page.locator("#profileDiscard").click();
    assert.equal(await page.locator("#profileChanges").isVisible(), false);
    await page.evaluate(() => (uiTest.failSave = true));
    await page.locator("#profileBundle").selectOption("openSource");
    await page.locator("#profileSave").click();
    assert.equal(
      await page.locator("#profileChanges").isVisible(),
      true,
      "failed save lost draft",
    );
  } else if (c.view === "popup.html" && c.populated) {
    await page.locator("#thundy-analysis-status .mode").waitFor();
    const sourceText = await page.locator("#thundy-analysis-status .card:not(.finding-card):visible").innerText();
    for (const brand of ["Hybrid Analysis","VirusTotal","URLhaus","AbuseIPDB","urlscan.io"])
      assert.ok(sourceText.includes(brand), "missing source: " + brand);
    const sourceCatalog = JSON.parse(fs.readFileSync(path.join(root,catalogFile(c.lang))));
    for (const key of ["analysisMixed","analysisSource_cache","analysisSource_stored","analysisState_submitted","analysisPartial"])
      assert.ok(sourceText.includes(sourceCatalog[key].message), "missing state: " + key);

    const sourceSummary = page.locator("#thundy-analysis-status details summary").first();
    await sourceSummary.focus();
    await page.keyboard.press("Enter");
    assert.equal(await sourceSummary.evaluate(el=>el.parentElement.open),true);
    await page.keyboard.press("Space");
    assert.equal(await sourceSummary.evaluate(el=>el.parentElement.open),false);
    await page.keyboard.press("Enter");
    const sourceFocusKey = await sourceSummary.getAttribute("data-focus-key");
    await page.evaluate(async()=>{
      const snapshot=await browser.runtime.sendMessage({action:"getMessageAnalysis",messageId:42});
      ThundyAnalysis.render({...snapshot,rows:snapshot.rows.map((row,index)=>index===0?{...row,state:"running"}:row)},ThundyAnalysis.labels(key=>browser.i18n.getMessage(key)));
    });
    assert.equal(await page.locator("#thundy-analysis-status").evaluate(el=>el.shadowRoot.activeElement?.dataset.focusKey),sourceFocusKey);
    assert.equal(await sourceSummary.evaluate(el=>el.parentElement.open),true);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator("#thundy-analysis-status").evaluate(el=>el.shadowRoot.activeElement?.dataset.focusKey),"local-score-breakdown");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator("#thundy-analysis-status").evaluate(el=>el.shadowRoot.activeElement?.dataset.focusKey),"view-switch");

    const hybridPanel=page.locator("#thundy-analysis-status .hybrid-expert");
    await hybridPanel.locator(":scope > summary").focus();
    await page.keyboard.press("Enter");
    assert.equal(await hybridPanel.evaluate(el=>el.open),true);
    const mitre=hybridPanel.locator('[data-key="hybrid:attachment:1.2:mitre"]');
    await mitre.locator("summary").focus();await page.keyboard.press("Enter");
    await mitre.locator("dd").first().waitFor();
    assert.ok((await mitre.innerText()).includes("T1059"));
    assert.ok((await hybridPanel.innerText()).includes(sourceCatalog.hybridExpertMissing.message));
    assert.ok((await hybridPanel.innerText()).includes(sourceCatalog.hybridExpertEmpty.message));
    assert.equal(await hybridPanel.locator("img,script,a").count(),0);

    assert.equal(
      await page.locator(".local-risk .risk-meter").getAttribute("value"),
      "72",
    );
    assert.equal(
      await page.locator("#subject").innerText(),
      "Synthetic message",
    );
    assert.equal(
      await page.locator("#thundy-consent-notice").isVisible(),
      true,
    );
    assert.equal(await page.evaluate(() => uiTest.permissionRequests), 0);
  } else if (c.view === "audit.html") {
    if (c.populated) {
      assert.equal(await page.locator("#auditRows tr").count(), 2);
      const row = page.locator("#auditRows tr.audit-risky");
      assert.ok(
        (await row.innerText()).includes("72"),
        "decision-time score disappeared",
      );
      const catalog = JSON.parse(
        fs.readFileSync(path.join(root, catalogFile(c.lang))),
      );
      const historical = await row.locator("td").nth(3).textContent();
      assert.ok(historical.includes(catalog.auditVerdictAtDecision.message));
      assert.ok(historical.includes(catalog.providerMalicious.message));
      assert.ok(!historical.includes(catalog.providerNoDetection.message));
      assert.equal(
        await row.locator("code").textContent(),
        "https://opened.example.invalid/path?x=1",
      );
      assert.equal(
        await page.locator("#auditRows a").count(),
        0,
        "audit URL became navigable",
      );
      await page.locator("#auditOutcome").selectOption("ABORTED");
      await page.waitForFunction(() => document.querySelectorAll('#auditRows tr').length === 1);
      assert.equal(await page.locator("#auditRows tr").count(), 1);
      await page.locator("#auditJson").click();
      assert.ok(await page.locator("#auditFullCancel").evaluate(el=>document.activeElement===el));
      await page.locator("#auditFullSave").click();
      await page.waitForFunction(() => uiTest.downloads.length === 1);
      const downloaded = JSON.parse(
        await page.evaluate(() => uiTest.downloads[0].content),
      );
      assert.deepEqual(
        downloaded.payload.records.map((r) => ({
          id: r.id,
          url: r.url,
          score: r.scoreAtDecision,
          outcome: r.outcome,
          verdict: r.verdictAtDecision,
        })),
        [
          {
            id: "synthetic-abort",
            url: "https://aborted.example.invalid/path",
            score: 18,
            outcome: "ABORTED",
            verdict: "UNKNOWN",
          },
        ],
      );
      assert.equal(
        downloaded.sha256,
        require("node:crypto")
          .createHash("sha256")
          .update(JSON.stringify(downloaded.payload))
          .digest("hex"),
      );
      await page.locator("#auditShare").click();
      await page.waitForFunction(() => uiTest.downloads.length === 2);
      const redacted=await page.evaluate(()=>uiTest.downloads[1].content);
      assert.equal(JSON.parse(redacted).payload.kind,'thundy-link-audit-redacted');
      assert.doesNotMatch(redacted,/example\.invalid|synthetic-abort|profileId|reasons/);
      await page.locator("#auditOutcome").selectOption("");
      await page.waitForFunction(() => document.querySelectorAll("#auditRows tr").length === 2);
      assert.equal(await page.locator("#auditRows tr").count(), 2);
    }
    await page.locator("#auditClear").click();
    assert.equal(
      await page.locator("#auditConfirm").evaluate((el) => el.open),
      true,
    );
    const dialog = await new AxeBuilder({ page }).withTags(tags).analyze();
    assert.deepEqual(
      dialog.violations.map((v) => v.id),
      [],
      "audit dialog accessibility",
    );
    await page.keyboard.press("Escape");
    assert.equal(
      await page.locator("#auditConfirm").evaluate((el) => el.open),
      false,
    );
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "auditClear",
      "dialog focus return",
    );
  } else if (c.view === "onboarding.html") {
    for (let i = 1; i <= 2; i++) {
      await page.locator("#next").click();
      assert.equal(
        await page.evaluate(
          (step) =>
            document.activeElement ===
            document.querySelector("#step" + step + " h2"),
          i,
        ),
        true,
        "wizard focus",
      );
    }
  }
  assert.equal(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
    true,
    "overflow after interaction",
  );
}
async function main() {
  const o = options(process.argv.slice(2));
  o.out = path.join(
    o.out,
    new Date().toISOString().replaceAll(":", "-") +
      "-" +
      require("node:crypto").randomUUID().slice(0, 8),
  );
  fs.mkdirSync(o.out, { recursive: true, mode: 0o700 });
  const addonOnly = o.view === 'message' || o.view?.endsWith('.html');
  const reviews = addonOnly ? { kinds: [], pages: new Map(), cleanup() {} } : createReviews(),
    server = startServer(reviews);
  let browser;
  const report = {
    sourceFingerprint: require("../scripts/candidate-evidence.js").sourceFingerprint(root),
    schemaVersion: 1,
    kind: "thundy-browser-ui-check",
    matrix: o.matrix,
    cssZoom: o.zoom,
    language: o.lang ?? "all",
    view: o.view ?? "all",
    startedAt: new Date().toISOString(),
    commit: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim(),
    sourceDirty:
      execFileSync("git", ["status", "--porcelain"], {
        cwd: root,
        encoding: "utf8",
      }).trim().length > 0,
    syntheticBrowserAPIs: true,
    realThunderbirdVerified: false,
    screenReaderVerified: false,
    wcagCertification: false,
    axeTags: tags,
    results: [],
  };
  try {
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({
      ...(o.browser ? { executablePath: o.browser } : {}),
      args: process.getuid?.() === 0 ? ["--no-sandbox"] : [],
    });
    report.browser = browser.version();
    report.playwright = require("playwright/package.json").version;
    report.axe = require("axe-core/package.json").version;
    const jobs = matrix(o, reviews.kinds);
    report.planned = jobs.length;
    let cursor = 0;
    const worker = async () => {
      while (cursor < jobs.length) {
        const c = jobs[cursor++],
          result = { ...c },
          errors = [],
          network = [],
          context = await browser.newContext({
            viewport: { width: c.width, height: 1000 },
            colorScheme: c.scheme,
            acceptDownloads: true,
            locale: c.lang,
          });
        let page;
        try {
          await context.route("**/*", (route) => {
            const url = route.request().url();
            if (url.startsWith(origin + "/") || url.startsWith("blob:"))
              return route.continue();
            network.push(url);
            return route.abort("blockedbyclient");
          });
          if (c.kind === "addon" || c.kind === "message")
            await context.addInitScript(addonMock, {
              catalog: JSON.parse(
                fs.readFileSync(
                  path.join(root, catalogFile(c.lang)),
                ),
              ),
              lang: c.lang,
              version: require("../manifest.json").version,
              populated: c.populated === true,
              scenario: c.scenario,
              density: c.density,
            });
          page = await context.newPage();
          page.setDefaultTimeout(10000);
          page.on("pageerror", (e) => errors.push(e.message));
          await page.goto(origin + c.url);
          if (c.kind === "message")
            await prepareMessage(
              page,
              c,
              JSON.parse(
                fs.readFileSync(
                  path.join(root, catalogFile(c.lang)),
                ),
              ),
            );
          await ready(page, c);
          if (o.zoom !== 1) await page.evaluate(zoom => { document.documentElement.style.zoom = String(zoom); }, o.zoom);
          Object.assign(result, await checks(page, c));
          await interaction(page, c);
          if (["security.html","source_export.html","api_debug.html","hybrid_report.html","attachment_download.html"].includes(c.view)) Object.assign(result,await checks(page,c));
          // The options interaction explicitly imports a light appearance profile.
          if (c.view === "options.html") Object.assign(result,await checks(page,{...c,scheme:'light'}));
          if (c.kind === "message")
            Object.assign(result, await checkMessage(page, c, tags));
          assert.deepEqual(errors, [], "page errors");
          assert.deepEqual(network, [], "external requests");
          result.status = "passed";
        } catch (error) {
          result.status = "failed";
          result.error = error.message;
          if (error.violations) { result.violations = error.violations; console.error(JSON.stringify({id:c.id,violations:error.violations})); }
          result.pageErrors = errors;
          result.externalRequests = network;
          await page
            ?.screenshot({
              path: path.join(o.out, c.id + ".png"),
              fullPage: true,
            })
            .catch(() => {});
        } finally {
          await context.close();
          report.results.push(result);
          if (report.results.length % 25 === 0)
            console.log(
              `UI progress: ${report.results.length}/${report.planned}`,
            );
          if (result.status === "failed")
            process.stderr.write(c.id + ": " + result.error + "\n");
        }
      }
    };
    const outcomes = await Promise.allSettled([worker(), worker()]);
    for (const outcome of outcomes)
      if (outcome.status === "rejected") throw outcome.reason;
    assert.equal(
      report.results.length,
      report.planned,
      "incomplete browser matrix",
    );
  } catch (error) {
    report.fatalError = error.message;
    throw error;
  } finally {
    await browser?.close();
    await new Promise((r) => server.close(r));
    reviews.cleanup();
    report.finishedAt = new Date().toISOString();
    report.passed = report.results.filter((r) => r.status === "passed").length;
    report.failed = report.results.filter((r) => r.status === "failed").length;
    report.results.sort((a, b) => a.id.localeCompare(b.id));
    fs.writeFileSync(
      path.join(o.out, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
      { mode: 0o600 },
    );
  }
  console.log(
    JSON.stringify({
      matrix: o.matrix,
      passed: report.passed,
      failed: report.failed,
      report: path.join(o.out, "report.json"),
    }),
  );
  if (report.failed) process.exitCode = 1;
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = { options, matrix };
