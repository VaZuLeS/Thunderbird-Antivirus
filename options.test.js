const fs = require('fs');
const vm = require('vm');
const path = require('path');
const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { JSDOM } = require('jsdom');

describe('options.js', () => {
    let context;
    let dom;

    beforeEach(() => {
        // Create mock environment
        dom = new JSDOM(`
            <!DOCTYPE html>
            <html>
                <body>
                    <input id="apikey" value="">
                    <input id="urlhausApikey" value="">
                    <input id="urlscanApikey" value="">
                    <input id="virustotalApikey" value="">
                    <input type="checkbox" data-provider-enabled="hybridanalysis" checked>
                    <select id="privacyTier"><option value="balanced">Balanced</option><option value="high">High</option></select>
                    <input id="customWhitelist" value="">
                    <input id="customBlacklist" value="">
                    <input type="checkbox" id="alwaysManual">
                    <input type="checkbox" id="autoScanLinks">
                    <input type="checkbox" id="submitUrlscan">
                    <input type="checkbox" id="submitHybrid">
                    <input type="checkbox" id="timeOfClickProtection">
                    <input type="checkbox" id="externalAnalysisConsent">
                    <select id="ipReputationProvider"><option value="none">none</option><option value="abuseipdb">abuseipdb</option><option value="virustotal">virustotal</option></select>
                    <input type="checkbox" id="ipReputationEnabled" checked>
                    <div id="ipReputationCredential" hidden>
                        <label id="ipReputationKeyLabel" for="ipReputationApiKey"></label>
                        <input id="ipReputationApiKey" value="">
                    </div>

                    <button id="save">Speichern</button>
                    <span id="saveStatus" style="display: none;">Erfolgreich gespeichert.</span>

                    <button id="clearCache">Cache leeren</button>
                    <span id="clearCacheStatus" style="display: none;"></span>
                </body>
            </html>
        `);

        context = {
            document: dom.window.document,
            browser: {
                runtime: { sendMessage: async () => ({ status: 'success' }) },
                storage: {
                    local: {
                        get: async () => ({
                            apikey: 'test-api-key',
                            urlhausApikey: 'test-urlhaus',
                            urlscanApikey: 'test-urlscan',
                            virustotalApikey: 'test-vt',
                            privacyTier: 'high',
                            customWhitelist: ['example.com', 'test.com'],
                            customBlacklist: ['bad.com'],
                            alwaysManual: true,
                            autoScanLinks: true,
                            timeOfClickProtection: false,
                            externalAnalysisConsent: true,
                            ipReputationProvider: 'abuseipdb',
                            ipReputationApiKey: 'ip-key'
                        }),
                        set: async (data) => {
                            context.browser.storage.local.lastSetData = { ...context.browser.storage.local.lastSetData, ...data };
                        },
                        lastSetData: null
                    }
                },
                permissions: {
                    contains: async () => true,
                    request: async () => true
                }
            },
            openDB: async (name, version) => ({ name, version }),
            clearStore: async (db, storeName) => true,
            console: {
                error: () => {},
                log: () => {}
            },
            confirm: () => true, // default confirm behavior for tests
            setTimeout: (cb, ms) => cb() // fire immediately for tests
        };

        vm.createContext(context);
        const code = fs.readFileSync(path.join(__dirname, 'options.js'), 'utf8');
        vm.runInContext((fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('provider_registry.js','utf8')), context);
        vm.runInContext(code, context);

        // Trigger DOMContentLoaded for all tests so listeners are attached
        const event = context.document.createEvent('Event');
        event.initEvent('DOMContentLoaded', true, true);
        context.document.dispatchEvent(event);
    });

    it('keeps independent admin and display forms outside the main unsaved-change indicator', () => {
        const document=context.document,indicator=document.createElement('span');indicator.id='settingsDirty';indicator.hidden=true;document.body.append(indicator);
        for(const id of ['securitySettingsForm','analysisDisplayForm']){
            const section=document.createElement('section');section.className='security-controls';const form=document.createElement('form');form.id=id;
            const input=document.createElement('input');form.append(input);section.append(form);document.body.append(section);
            input.dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.strictEqual(indicator.hidden,true,id);
        }
        document.getElementById('apikey').dispatchEvent(new dom.window.Event('input',{bubbles:true}));assert.strictEqual(indicator.hidden,false);
    });

    it('should load settings on DOMContentLoaded', async () => {
        // Wait a small tick to allow Promises in the listener to resolve
        await new Promise(resolve => setTimeout(resolve, 10));

        assert.strictEqual(context.document.getElementById('apikey').value, 'test-api-key');
        assert.strictEqual(context.document.getElementById('urlhausApikey').value, 'test-urlhaus');
        assert.strictEqual(context.document.getElementById('urlscanApikey').value, 'test-urlscan');
        assert.strictEqual(context.document.getElementById('virustotalApikey').value, 'test-vt');
        assert.strictEqual(context.document.getElementById('privacyTier').value, 'high');
        assert.strictEqual(context.document.getElementById('customWhitelist').value, 'example.com, test.com');
        assert.strictEqual(context.document.getElementById('customBlacklist').value, 'bad.com');
        assert.strictEqual(context.document.getElementById('alwaysManual').checked, true);
        assert.strictEqual(context.document.getElementById('autoScanLinks').checked, true);
        assert.strictEqual(context.document.getElementById('submitUrlscan').checked, false);
        assert.strictEqual(context.document.getElementById('submitHybrid').checked, false);
        assert.strictEqual(context.document.getElementById('timeOfClickProtection').checked, false);
        assert.strictEqual(context.document.getElementById('externalAnalysisConsent').checked, true);
        assert.strictEqual(context.document.getElementById('ipReputationProvider').value, 'abuseipdb');
        assert.strictEqual(context.document.getElementById('ipReputationApiKey').value, 'ip-key');

        const changeEvent = context.document.createEvent('Event');
        changeEvent.initEvent('change', true, true);

        // The privacy tier stays selectable: it governs the manual actions
        // (popup upload / URL scan) as well, see P0-2.
        const alwaysManualCheckbox = context.document.getElementById('alwaysManual');
        const privacyTierSelect = context.document.getElementById('privacyTier');

        // Initial is checked (true) in mock setup
        assert.strictEqual(privacyTierSelect.disabled, false);
        assert.ok(privacyTierSelect.title.includes('Immer manuell'));

        alwaysManualCheckbox.checked = false;
        alwaysManualCheckbox.dispatchEvent(changeEvent);
        assert.strictEqual(privacyTierSelect.disabled, false);
        assert.strictEqual(privacyTierSelect.title, '');

        // Check autoScanLinks disables timeOfClickProtection
        const autoScanLinksCheckbox = context.document.getElementById('autoScanLinks');
        const timeOfClickProtectionCheckbox = context.document.getElementById('timeOfClickProtection');

        // Initial is checked (true) in mock setup
        assert.strictEqual(timeOfClickProtectionCheckbox.disabled, false);
        assert.strictEqual(timeOfClickProtectionCheckbox.title, '');

        autoScanLinksCheckbox.checked = false;
        autoScanLinksCheckbox.dispatchEvent(changeEvent);
        assert.strictEqual(timeOfClickProtectionCheckbox.disabled, false);
        assert.strictEqual(timeOfClickProtectionCheckbox.title, '');
    });

    it('should save settings when save button is clicked', async () => {
        // Manually set values in DOM to simulate user input
        context.document.getElementById('apikey').value = 'new-api-key\n';
        context.document.getElementById('urlhausApikey').value = 'new-urlhaus';
        context.document.getElementById('urlscanApikey').value = 'new-urlscan';
        context.document.getElementById('virustotalApikey').value = 'new-vt\r';
        context.document.getElementById('privacyTier').value = 'balanced';
        context.document.getElementById('customWhitelist').value = 'new.com, another.com';
        context.document.getElementById('customBlacklist').value = 'verybad.com';
        context.document.getElementById('alwaysManual').checked = false;
        context.document.getElementById('autoScanLinks').checked = false;
        context.document.getElementById('submitHybrid').checked = true;
        context.document.getElementById('timeOfClickProtection').checked = true;
        context.document.getElementById('externalAnalysisConsent').checked = true;
        context.document.getElementById('ipReputationProvider').value = 'virustotal';
        context.document.getElementById('ipReputationApiKey').value = 'ip-key-new\n';

        const saveBtn = context.document.getElementById('save');
        saveBtn.click();

        assert.strictEqual(saveBtn.disabled, true);
        assert.strictEqual(saveBtn.textContent, 'Wird gespeichert...');

        await new Promise(resolve => setTimeout(resolve, 10));

        const savedData = context.browser.storage.local.lastSetData;
        assert.strictEqual(savedData.apikey, 'new-api-key'); // \n removed
        assert.strictEqual(savedData.urlhausApikey, 'new-urlhaus');
        assert.strictEqual(savedData.urlscanApikey, 'new-urlscan');
        assert.strictEqual(savedData.virustotalApikey, 'new-vt'); // \r removed
        assert.strictEqual(savedData.privacyTier, 'balanced');
        assert.strictEqual(savedData.customWhitelist.length, 2);
        assert.strictEqual(savedData.customWhitelist[0], 'new.com');
        assert.strictEqual(savedData.customWhitelist[1], 'another.com');
        assert.strictEqual(savedData.customBlacklist.length, 1);
        assert.strictEqual(savedData.customBlacklist[0], 'verybad.com');
        assert.strictEqual(savedData.alwaysManual, false);
        assert.strictEqual(savedData.autoScanLinks, false);
        assert.strictEqual(savedData.submitHybrid, true);
        assert.strictEqual(savedData.submitUrlscan, false);
        assert.strictEqual(savedData.timeOfClickProtection, true);
        assert.strictEqual(Object.hasOwn(savedData,'externalAnalysisConsent'), false);
        assert.strictEqual(savedData.ipReputationProvider, 'virustotal');
        assert.strictEqual(savedData.ipReputationApiKey, 'ip-key-new');

        assert.strictEqual(saveBtn.disabled, false);
        assert.strictEqual(saveBtn.textContent, 'Speichern');

        // saveStatus block
        // It sets display to 'inline' then after timeout to 'none'.
        // Since we mock setTimeout to fire immediately, it will be 'none' again.
        assert.strictEqual(context.document.getElementById('saveStatus').style.display, 'none');
    });

    it('pauses configured services without deleting keys and keeps IP keys tied to the chosen provider', async () => {
        await new Promise(resolve => setImmediate(resolve));
        const document = context.document;
        const select = document.getElementById('ipReputationProvider');
        const key = document.getElementById('ipReputationApiKey');
        const label = document.getElementById('ipReputationKeyLabel');
        assert.equal(label.textContent, 'AbuseIPDB API key');
        select.value = 'virustotal';
        select.dispatchEvent(new dom.window.Event('change'));
        assert.equal(key.value, '');
        assert.equal(label.textContent, 'VirusTotal API key for IP reputation');
        select.value = 'abuseipdb';
        select.dispatchEvent(new dom.window.Event('change'));
        assert.equal(key.value, 'ip-key');

        document.querySelector('[data-provider-enabled="hybridanalysis"]').checked = false;
        document.getElementById('ipReputationEnabled').checked = false;
        document.getElementById('save').click();
        await new Promise(resolve => setImmediate(resolve));
        const saved = context.browser.storage.local.lastSetData;
        assert.deepEqual(Array.from(saved.disabledProviders), ['hybridanalysis']);
        assert.equal(saved.apikey, 'test-api-key');
        assert.equal(saved.ipReputationEnabled, false);
        assert.equal(saved.ipReputationProvider, 'abuseipdb');
        assert.equal(saved.ipReputationApiKey, 'ip-key');
    });

    it('should handle save error', async () => {
        context.document.getElementById('apikey').value = 'dummy-key';
        context.browser.storage.local.set = async () => {
            throw new Error("mock error");
        };

        const saveBtn = context.document.getElementById('save');
        saveBtn.click();

        await new Promise(resolve => setTimeout(resolve, 10));

        assert.strictEqual(saveBtn.disabled, false);
        assert.strictEqual(saveBtn.textContent, 'Speichern');
    });

    it('should clear cache when clearCache button is clicked (success)', async () => {
        let openDBCalled = false;
        let clearStoreCalled = false;

        context.openDB = async (name, version) => {
            openDBCalled = true;
            assert.strictEqual(name, 'thunderbird_av');
            assert.strictEqual(version, 3);
            return { db: true };
        };

        context.clearStore = async (db, storeName) => {
            clearStoreCalled = true;
            assert.strictEqual(storeName, 'hybridanalysis');
            return true;
        };

        const clearBtn = context.document.getElementById('clearCache');
        clearBtn.click();

        assert.strictEqual(clearBtn.disabled, true);
        assert.strictEqual(clearBtn.textContent, 'Wird geleert...');

        await new Promise(resolve => setTimeout(resolve, 10));

        assert.strictEqual(openDBCalled, true);
        assert.strictEqual(clearStoreCalled, true);
        assert.strictEqual(clearBtn.disabled, false);
        assert.strictEqual(clearBtn.textContent, 'Cache leeren');

        const statusSpan = context.document.getElementById('clearCacheStatus');
        assert.strictEqual(statusSpan.textContent, 'Cache erfolgreich geleert.');
        assert.strictEqual(statusSpan.className, 'text-success ml-2');
        assert.strictEqual(statusSpan.style.display, 'none');
    });

    it('should not clear cache when confirmation is cancelled', async () => {
        let openDBCalled = false;
        let clearStoreCalled = false;

        context.confirm = () => false;

        context.openDB = async (name, version) => {
            openDBCalled = true;
            return { db: true };
        };

        context.clearStore = async (db, storeName) => {
            clearStoreCalled = true;
            return true;
        };

        const clearBtn = context.document.getElementById('clearCache');
        clearBtn.click();

        await new Promise(resolve => setTimeout(resolve, 10));

        assert.strictEqual(openDBCalled, false);
        assert.strictEqual(clearStoreCalled, false);

        // Reset the mock
        context.confirm = () => true;
    });

    it('should display info if cache is already empty or DB does not exist', async () => {
        context.clearStore = async () => false;

        context.document.getElementById('clearCache').click();
        await new Promise(resolve => setTimeout(resolve, 10));

        const statusSpan = context.document.getElementById('clearCacheStatus');
        assert.strictEqual(statusSpan.textContent, 'Datenbank existiert noch nicht oder ist bereits leer.');
        assert.strictEqual(statusSpan.className, 'text-success ml-2');
        assert.strictEqual(statusSpan.style.display, 'none');
    });

    it('should handle clear cache error', async () => {
        context.openDB = async () => {
            throw new Error("mock error");
        };

        context.document.getElementById('clearCache').click();
        await new Promise(resolve => setTimeout(resolve, 10));

        const statusSpan = context.document.getElementById('clearCacheStatus');
        assert.strictEqual(statusSpan.textContent, 'Fehler beim Leeren des Caches.');
        assert.strictEqual(statusSpan.className, 'text-danger ml-2');
        assert.strictEqual(statusSpan.style.display, 'none');
    });

    it('should enforce security attributes on all API key input fields in options.html', () => {
        const html = fs.readFileSync(path.join(__dirname, 'options.html'), 'utf8');
        const optionsDom = new JSDOM(html);
        const apiKeyIds = ['apikey', 'urlhausApikey', 'urlscanApikey', 'virustotalApikey', 'ipReputationApiKey'];

        for (const id of apiKeyIds) {
            const inputEl = optionsDom.window.document.getElementById(id);
            assert.ok(inputEl, `Input element #${id} should exist`);
            assert.strictEqual(inputEl.getAttribute('type'), 'password', `#${id} must have type="password"`);
            assert.strictEqual(inputEl.getAttribute('autocomplete'), 'off', `#${id} must have autocomplete="off"`);
            assert.strictEqual(inputEl.getAttribute('maxlength'), '255', `#${id} must have maxlength="255"`);
            assert.strictEqual(inputEl.getAttribute('spellcheck'), 'false', `#${id} must have spellcheck="false"`);
        }
    });
});

// Consent must not become true while the permission dialog is unresolved.
describe('atomic consent save', () => {
    it('keeps consent false while the dialog is pending and after rejection', async () => {
        const { JSDOM } = require('jsdom');
        const dom = new JSDOM(fs.readFileSync(path.join(__dirname, 'options.html'), 'utf8'));
        let finish, saved = {externalAnalysisConsent:false};
        const history = [];
        const permission = new Promise(resolve => { finish = resolve; });
        const context = vm.createContext({
            document: dom.window.document, console, setTimeout, clearTimeout,
            browser: {
                storage: { local: { get: async () => ({...saved}), set: async data => { history.push(data); Object.assign(saved, data); } } },
                permissions: { getAll: async () => ({ data_collection: [] }), request: () => permission },
                runtime: { sendMessage: async () => ({ status: 'success' }) }
            }
        });
        vm.runInContext((fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('provider_registry.js','utf8')),context);
        vm.runInContext(fs.readFileSync('api_gateway.js','utf8'),context);
        vm.runInContext(fs.readFileSync(path.join(__dirname, 'options.js'), 'utf8'), context);
        dom.window.document.dispatchEvent(new dom.window.Event('DOMContentLoaded'));
        await new Promise(resolve => setImmediate(resolve));
        dom.window.document.getElementById('externalAnalysisConsent').checked = true;
        dom.window.document.getElementById('save').click();
        await new Promise(resolve => setImmediate(resolve));
        assert.strictEqual(saved.externalAnalysisConsent, false);
        finish(false);
        await new Promise(resolve => setImmediate(resolve));
        assert.strictEqual(saved.externalAnalysisConsent, false);
        assert.ok(history.every(item => item.externalAnalysisConsent !== true));
    });
});

describe('ProviderKeyTester and test buttons', () => {
    let originalFetch;

    function loadTester(customContext = {}) {
        const html = fs.readFileSync(path.join(__dirname, 'options.html'), 'utf8');
        const dom = new JSDOM(html);
        const { window } = dom;
        const { document } = window;
        window.confirm=()=>true;
        const defaultBrowser = {
            storage: { local: { get: async () => ({}), set: async () => ({}) } },
            permissions: { contains: async () => true, request: async () => true, getAll: async () => ({}) },
            runtime: { getManifest: () => ({ version: '1.24.8' }) }
        };
        const context = vm.createContext({
            window,
            document,
            console,
            setTimeout,
            clearTimeout,
            AbortController,
            URL,
            Blob,
            fetch: (...args) => globalThis.fetch(...args),
            ...customContext,
            browser: {
                ...defaultBrowser,
                ...(customContext.browser || {}),
                storage: { ...defaultBrowser.storage, ...(customContext.browser?.storage || {}) },
                permissions: { ...defaultBrowser.permissions, ...(customContext.browser?.permissions || {}) }
            },
            ThundyI18n: {
                get: (k) => k
            }
        });
        vm.runInContext((fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('provider_registry.js','utf8')),context);
        vm.runInContext(fs.readFileSync('api_gateway.js','utf8'),context);
        vm.runInContext(fs.readFileSync(path.join(__dirname, 'options.js'), 'utf8') + '\nglobalThis.tester = ProviderKeyTester;', context);
        return context.tester;
    }

    it('returns empty status when key is whitespace or empty', async () => {
        const tester = loadTester();
        const res1 = await tester.testKey('virustotal', '');
        assert.strictEqual(res1.status, 'empty');
        const res2 = await tester.testKey('virustotal', '   \n  ');
        assert.strictEqual(res2.status, 'empty');
    });

    it('returns error for unknown provider', async () => {
        const tester = loadTester();
        const res = await tester.testKey('nonexistent', 'somekey');
        assert.strictEqual(res.status, 'error');
    });

    it('requests permission if missing and reports permission_denied if user rejects', async () => {
        const mockPermissions = {
            contains: async () => false,
            request: async () => false
        };
        const tester = loadTester({ browser: { permissions: mockPermissions } });
        const res = await tester.testKey('hybridanalysis', 'dummykey', mockPermissions);
        assert.strictEqual(res.status, 'permission_denied');
    });

    it('tests Hybrid Analysis: 200 or 404 is valid, 401 is invalid_key, 429 is rate_limited', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url, opts) => {
                assert.ok(url.includes('hybrid-analysis.com'));
                assert.strictEqual(opts.headers['api-key'], 'my-ha-key');
                assert.strictEqual(opts.headers['User-Agent'], 'Falcon activity client');
                return { status: 404 };
            };
            const res404 = await tester.testKey('hybridanalysis', 'my-ha-key', mockPermissions);
            assert.strictEqual(res404.status, 'valid');

            globalThis.fetch = async () => ({ status: 200 });
            const res200 = await tester.testKey('hybridanalysis', 'my-ha-key', mockPermissions);
            assert.strictEqual(res200.status, 'valid');

            globalThis.fetch = async () => ({ status: 401 });
            const res401 = await tester.testKey('hybridanalysis', 'bad-key', mockPermissions);
            assert.strictEqual(res401.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 403 });
            const res403 = await tester.testKey('hybridanalysis', 'bad-key', mockPermissions);
            assert.strictEqual(res403.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 429 });
            const res429 = await tester.testKey('hybridanalysis', 'rate-key', mockPermissions);
            assert.strictEqual(res429.status, 'rate_limited');

            globalThis.fetch = async () => ({ status: 500 });
            const res500 = await tester.testKey('hybridanalysis', 'err-key', mockPermissions);
            assert.strictEqual(res500.status, 'rate_limited', 'shared transport preserves the previous quota backoff');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('tests VirusTotal: 200 or 404 is valid, 401 is invalid_key, 429 is rate_limited', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url, opts) => {
                assert.ok(url.includes('virustotal.com'));
                assert.strictEqual(opts.headers['x-apikey'], 'vt-key-123');
                return { status: 200 };
            };
            const res200 = await tester.testKey('virustotal', 'vt-key-123', mockPermissions);
            assert.strictEqual(res200.status, 'valid');

            globalThis.fetch = async () => ({ status: 404 });
            const res404 = await tester.testKey('virustotal', 'vt-key-123', mockPermissions);
            assert.strictEqual(res404.status, 'valid');

            globalThis.fetch = async () => ({ status: 401 });
            const res401 = await tester.testKey('virustotal', 'bad-key', mockPermissions);
            assert.strictEqual(res401.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 429 });
            const res429 = await tester.testKey('virustotal', 'rate-key', mockPermissions);
            assert.strictEqual(res429.status, 'rate_limited');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('tests URLhaus: detects invalid_api_key in 200 JSON, handles 401 and 429', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url, opts) => {
                assert.ok(url.includes('urlhaus-api.abuse.ch'));
                assert.strictEqual(opts.method, 'POST');
                assert.strictEqual(opts.headers['Auth-Key'], 'uh-key');
                return {
                    status: 200,
                    json: async () => ({ query_status: 'no_results' })
                };
            };
            const resOk = await tester.testKey('urlhaus', 'uh-key', mockPermissions);
            assert.strictEqual(resOk.status, 'valid');

            globalThis.fetch = async () => ({
                status: 200,
                json: async () => ({ query_status: 'invalid_api_key' })
            });
            const resInvalidStatus = await tester.testKey('urlhaus', 'uh-bad-key', mockPermissions);
            assert.strictEqual(resInvalidStatus.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 401 });
            const res401 = await tester.testKey('urlhaus', 'uh-bad-key', mockPermissions);
            assert.strictEqual(res401.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 429 });
            const res429 = await tester.testKey('urlhaus', 'uh-rate-key', mockPermissions);
            assert.strictEqual(res429.status, 'rate_limited');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('tests AbuseIPDB: 200 is valid, 401 is invalid_key, 429 is rate_limited', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url, opts) => {
                assert.ok(url.includes('api.abuseipdb.com'));
                assert.strictEqual(opts.headers['Key'], 'abuse-key');
                return { status: 200 };
            };
            const res200 = await tester.testKey('abuseipdb', 'abuse-key', mockPermissions);
            assert.strictEqual(res200.status, 'valid');

            globalThis.fetch = async () => ({ status: 401 });
            const res401 = await tester.testKey('abuseipdb', 'bad-key', mockPermissions);
            assert.strictEqual(res401.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 429 });
            const res429 = await tester.testKey('abuseipdb', 'rate-key', mockPermissions);
            assert.strictEqual(res429.status, 'rate_limited');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('tests urlscan: authenticated 200 is valid, 401 is invalid_key, 429 is rate_limited', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url, opts) => {
                assert.ok(url.includes('urlscan.io'));
                assert.strictEqual(opts.headers['API-Key'], 'urlscan-key');
                return { status: 200, json: async () => ({results:[]}), headers: new Headers({'X-Rate-Limit-Scope':'user'}) };
            };
            const res200 = await tester.testKey('urlscan', 'urlscan-key', mockPermissions);
            assert.strictEqual(res200.status, 'valid');

            globalThis.fetch = async () => ({ status: 401 });
            const res401 = await tester.testKey('urlscan', 'bad-key', mockPermissions);
            assert.strictEqual(res401.status, 'invalid_key');

            globalThis.fetch = async () => ({ status: 429 });
            const res429 = await tester.testKey('urlscan', 'rate-key', mockPermissions);
            assert.strictEqual(res429.status, 'rate_limited');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('handles network exceptions safely without throwing', async () => {
        const mockPermissions = { contains: async () => true };
        const tester = loadTester();
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async () => {
                throw new Error('Network timeout');
            };
            const res = await tester.testKey('virustotal', 'key', mockPermissions);
            assert.strictEqual(res.status, 'error');
            assert.strictEqual(res.message,'Connection failed');
        } finally {
            globalThis.fetch = oldFetch;
        }
    });

    it('wires up test buttons in options.html and displays results in status spans', async () => {
        const html = fs.readFileSync(path.join(__dirname, 'options.html'), 'utf8');
        const dom = new JSDOM(html, { runScripts: 'outside-only' });
        const { window } = dom;
        const { document } = window;
        window.confirm=()=>true;
        const oldFetch = globalThis.fetch;

        try {
            globalThis.fetch = async (url) => {
                if (url.includes('virustotal.com')) return { status: 200 };
                if (url.includes('urlhaus-api.abuse.ch')) return { status: 200, json: async () => ({ query_status: 'invalid_api_key' }) };
                return { status: 401 };
            };

            const grants = [];
            const allowed = new Set(['https://www.virustotal.com/*','https://urlhaus-api.abuse.ch/*']);
            const deniedOrigin = 'https://urlscan.io/*';
            const hybridOrigin = 'https://hybrid-analysis.com/*';
            const writes = [];
            const mockBrowser = {
                storage: {
                    local: {
                        get: async () => ({
                            externalAnalysisConsent: true,
                            apikey: 'test-ha-key',
                            urlscanApikey: 'test-us-key',
                            virustotalApikey: 'test-vt-key',
                            urlhausApikey: 'test-uh-key',
                            ipReputationProvider: 'none',
                            ipReputationApiKey: ''
                        }),
                        set: async value => { writes.push(value); }
                    }
                },
                permissions: {
                    contains: async ({origins = []}) => origins.every(origin => allowed.has(origin)),
                    request: async ({origins}) => {
                        grants.push(...origins);
                        if (origins.includes(deniedOrigin)) return false;
                        for (const origin of origins) allowed.add(origin);
                        return true;
                    },
                    getAll: async () => ({})
                },
                runtime: {
                    getManifest: () => ({ version: '1.24.8' })
                }
            };

            const source = fs.readFileSync(path.join(__dirname, 'options.js'), 'utf8');
            const context = vm.createContext({
                window,
                document,
                browser: mockBrowser,
                console,
                setTimeout,
                clearTimeout,
                AbortController,
                URL,
                Blob,
                fetch: (...args) => globalThis.fetch(...args),
                ThundyI18n: {
                    get: (k) => k
                }
            });
            vm.runInContext((fs.readFileSync('provider_results.js','utf8')+'\n'+fs.readFileSync('provider_registry.js','utf8')),context);
            vm.runInContext(fs.readFileSync('api_gateway.js','utf8'),context);
            vm.runInContext(source, context);

            // Fire DOMContentLoaded
            document.dispatchEvent(new window.Event('DOMContentLoaded'));
            await new Promise(r => setTimeout(r, 20));

            document.getElementById('save').click();
            await new Promise(setImmediate);
            assert.ok(writes.length > 0);
            assert.ok(writes.every(write => !Object.hasOwn(write,'externalAnalysisConsent')));
            assert.deepEqual(grants,[]);
            const urlscanGrant = document.getElementById('testUrlscanKeyStatus').nextElementSibling;
            const hybridGrant = document.getElementById('testHybridKeyStatus').nextElementSibling;
            urlscanGrant.click();
            await new Promise(setImmediate);
            assert.equal(urlscanGrant.hidden,false);
            hybridGrant.click();
            await new Promise(setImmediate);
            assert.equal(hybridGrant.hidden,true);
            assert.deepEqual(grants,[deniedOrigin,hybridOrigin]);

            // 1. VirusTotal button test
            const vtBtn = document.getElementById('testVirustotalKey');
            const vtStatus = document.getElementById('testVirustotalKeyStatus');
            assert.ok(vtBtn);
            assert.ok(vtStatus);

            vtBtn.click();
            await new Promise(r => setTimeout(r, 20));
            assert.strictEqual(vtStatus.textContent, 'testApiKeyValid');
            assert.ok(vtStatus.classList.contains('text-success'));

            // Typing into the field clears status
            const vtInput = document.getElementById('virustotalApikey');
            vtInput.dispatchEvent(new window.Event('input'));
            assert.strictEqual(vtStatus.textContent, '');

            // 2. URLhaus button test (invalid key)
            const uhBtn = document.getElementById('testUrlhausKey');
            const uhStatus = document.getElementById('testUrlhausKeyStatus');
            uhBtn.click();
            await new Promise(r => setTimeout(r, 20));
            assert.strictEqual(uhStatus.textContent, 'testApiKeyInvalid');
            assert.ok(uhStatus.classList.contains('text-danger'));

            // 3. IP reputation button test with "none" provider
            const ipBtn = document.getElementById('testIpReputationKey');
            const ipStatus = document.getElementById('testIpReputationKeyStatus');
            const ipInput = document.getElementById('ipReputationApiKey');
            ipInput.value = 'some-ip-key';
            ipBtn.click();
            await new Promise(r => setTimeout(r, 20));
            assert.strictEqual(ipStatus.textContent, 'testApiKeySelectProvider');
            assert.ok(ipStatus.classList.contains('text-warning'));

            // Switch to virustotal provider and test
            const ipProviderSelect = document.getElementById('ipReputationProvider');
            ipProviderSelect.value = 'virustotal';
            ipBtn.click();
            await new Promise(r => setTimeout(r, 20));
            assert.strictEqual(ipStatus.textContent, 'testApiKeyValid');
            assert.ok(ipStatus.classList.contains('text-success'));
        } finally {
            globalThis.fetch = oldFetch;
        }
    });
});

