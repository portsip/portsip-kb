#!/usr/bin/env node
/**
 * Phase 2.2 Hardened Headless Chromium CDP E2E Verification Suite
 *
 * Improvements over Phase 2.1:
 *   - Never calls process.exit(1) inside try (uses process.exitCode = 1 so finally ALWAYS
 *     closes Chrome and deletes temporary user-data-dir).
 *   - Auto-detects Chrome on Windows & Linux (/usr/bin/google-chrome, chromium).
 *   - Adds complete assertions for:
 *       * Browser Back (`step5Back`): hash + targetFound + inViewportNearTop + scrollY > 0
 *       * SMS/MMS continuous switch: hash + targetFound + inViewportNearTop + zero failed HTTP reqs
 *       * Scalar root pages (`v22.9.2`, `v22.9`, `v22.2`): SSR/live documentTitle includes version,
 *         zero failed HTTP reqs, JSON download link/button + live JSON spec content check,
 *         and expanding a real schema model (`id-2`) under Models on v22.9.2.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:3088';
const CDP_PORT = Number(process.env.E2E_CDP_PORT || 9231);
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOT_DIR || '';

function resolveChromePath() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Could not locate Chrome/Chromium binary. Set CHROME_PATH env var.');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { ${expression} })()`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`JS exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }
  async close() {
    try {
      this.ws?.close();
    } catch {}
  }
}

async function waitForCdp(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error(`Timed out waiting for Chrome CDP on port ${port}`);
}

async function waitForCondition(cdp, jsCondition, timeoutMs = 20000, intervalMs = 250) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const ok = await cdp.evalJson(`return Boolean(${jsCondition});`);
      if (ok) return true;
    } catch {}
    await sleep(intervalMs);
  }
  return false;
}

async function main() {
  const chromePath = resolveChromePath();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'portsip-cdp-'));
  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${userDataDir}`,
      '--window-size=1440,900',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-gpu',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let cdp;
  const failures = [];
  const assert = (cond, msg) => {
    if (!cond) failures.push(msg);
  };

  const results = {
    scalarDeepLinks: [],
    continuousNavigation: {},
    specDistinction: {},
    scalarRoots: [],
    modelExpansion: null,
    pilotDocs: [],
    failures,
  };

  try {
    const wsUrl = await waitForCdp(CDP_PORT);
    cdp = new CdpClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Network.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const pageErrors = [];
    const pageFailedReqs = [];
    const pageExternalReqs = [];

    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error' || p.args.some(a => a.value === 'Falling back to the complete search index')) {
        pageErrors.push(p.args.map((a) => a.value ?? a.description).join(' '));
      }
    });
    cdp.on('Runtime.exceptionThrown', (p) => {
      pageErrors.push(p.exceptionDetails?.text || 'Uncaught exception');
    });
    cdp.on('Network.requestWillBeSent', (p) => {
      const url = p.request?.url || '';
      if (/^https?:\/\//i.test(url) && !url.startsWith(BASE_URL)) {
        pageExternalReqs.push(url);
      }
    });
    cdp.on('Network.responseReceived', (p) => {
      const status = p.response?.status || 0;
      const url = p.response?.url || '';
      if (status >= 400 && url.startsWith(BASE_URL)) {
        pageFailedReqs.push(`${status} ${url}`);
      }
    });

    const resetTrackers = () => {
      pageErrors.length = 0;
      pageFailedReqs.length = 0;
      pageExternalReqs.length = 0;
    };

    const pressKey = async (key, code, virtualKey, modifiers = 0) => {
      for (const type of ['rawKeyDown', 'keyUp']) {
        await cdp.send('Input.dispatchKeyEvent', {type, key, code, modifiers,
          windowsVirtualKeyCode: virtualKey, nativeVirtualKeyCode: virtualKey});
      }
    };
    // Hold just the app bundle to exercise typing into server-rendered HTML
    // deterministically, even on a fast local CI runner.
    await cdp.send('Fetch.enable', {patterns: [{urlPattern: '*/assets/js/main.*.js'}]});
    try {
      await cdp.send('Page.navigate', {url: `${BASE_URL}/`});
      assert(await waitForCondition(cdp, `document.readyState === 'interactive' &&
        document.documentElement.dataset.hasHydrated === 'false' &&
        document.querySelector('.navbar__search-input')`), 'Expected SSR search before hydration');
      await pressKey('k', 'KeyK', 75, 2);
      assert(await cdp.evalJson("return document.activeElement.matches('.navbar__search-input')"),
        'Ctrl+K before hydration');
      await cdp.send('Input.insertText', {text: 'Install IM Service'});
    } finally {
      await cdp.send('Fetch.disable');
    }
    assert(await waitForCondition(cdp,
      "document.querySelector('.navbar__search')?.innerText.includes('Install IM Service')"),
      'Hydration must preserve an early query and show its results');
    await pressKey('Escape', 'Escape', 27);
    const homeReady = await waitForCondition(cdp,
      `document.readyState === 'complete' && document.querySelector('header.hero h1')`, 15000);
    if (!homeReady) throw new Error('Homepage hero did not load');
    const home = await cdp.evalJson(`
      const title = document.querySelector('header.hero h1');
      const logo = document.querySelector('.navbar__brand img');
      const cards = [...document.querySelectorAll('main a h3')];
      return {
        title: title.textContent.trim(),
        headings: document.querySelectorAll('h1').length,
        font: getComputedStyle(document.body).fontFamily,
        bodySize: getComputedStyle(document.body).fontSize,
        titleSize: getComputedStyle(title).fontSize,
        gradient: getComputedStyle(title.closest('header')).backgroundImage,
        logo: logo?.naturalWidth === 222 && logo.naturalHeight === 108 &&
          new URL(logo.src).pathname === '/img/portsip-wordmark.png',
        logoHref: logo?.closest('a')?.href,
        logoTarget: logo?.closest('a')?.target,
        buttons: document.querySelectorAll('header.hero a.button').length,
        cards: cards.length,
        columns: new Set(cards.map(c => Math.round(c.getBoundingClientRect().left))).size,
        overflow: document.documentElement.scrollWidth > innerWidth
      };
    `);
    results.homepage = home;
    assert(home.title === 'Welcome to PortSIP Documentation' && home.headings === 1, 'Homepage H1');
    assert(home.bodySize === '16px' && home.font.startsWith('system-ui') && home.titleSize === '52px',
      'Homepage typography');
    assert(home.logo && home.buttons === 2, 'Homepage hero');
    assert(home.logoHref === 'https://www.portsip.com/' && home.logoTarget === '_self',
      'Navbar logo must open the PortSIP website in the current tab');
    // Verify the image selected by the page CSS, including its local content hash.
    const banners = await cdp.evalJson(`
      const root = document.documentElement;
      const original = root.dataset.theme;
      const backgrounds = [];
      try {
        for (const theme of ['light', 'dark']) {
          root.dataset.theme = theme;
          const style = getComputedStyle(document.querySelector('header.hero'));
          const css = style.backgroundImage;
          const src = css.match(/url\\("([^"]+)"\\)/)?.[1];
          if (!src || new URL(src).origin !== location.origin) throw Error('Missing local ' + theme + ' hero');
          const img = new Image();
          img.src = src;
          await img.decode();
          backgrounds.push({
            theme, path: new URL(src).pathname,
            dimensions: [img.naturalWidth, img.naturalHeight],
            fallback: css.includes('linear-gradient') && style.textAlign === 'center',
          });
        }
      } finally {
        if (original == null) delete root.dataset.theme;
        else root.dataset.theme = original;
      }
      return backgrounds;
    `);
    results.homepage.banners = banners;
    for (const banner of banners) {
      const file = new RegExp('^/assets/images/hero-bg-' + banner.theme + '-[a-f0-9]{8,}[.]webp$');
      assert(file.test(banner.path) && banner.dimensions.join('x') === '1344x756' && banner.fallback,
        'Homepage banner: ' + JSON.stringify(banner));
    }
    assert(home.cards === 6 && home.columns === 3 && !home.overflow, 'Homepage desktop grid');
    assert(await waitForCondition(cdp, "document.documentElement.dataset.hasHydrated === 'true'"),
      'Homepage hydration');
    assert(await cdp.evalJson(`
      return !performance.getEntriesByType('resource').some(r => r.name.includes('portsip-one-all-'));
    `), 'Below-fold product screenshot fetched during initial load');
    await cdp.evalJson("document.querySelector('#what-is-portsip img').scrollIntoView();");
    assert(await waitForCondition(cdp, `
      Array.from(document.querySelectorAll('#what-is-portsip img')).some(img =>
        img.currentSrc.includes('portsip-one-all-') && img.naturalWidth === 2000)`),
      'Product screenshot must load on scroll');
    await cdp.evalJson("window.scrollTo(0, 0)");

    await pressKey('k', 'KeyK', 75, 2);
    assert(await waitForCondition(cdp, "document.activeElement.matches('.navbar__search-input')"),
      'Ctrl+K must focus search');
    results.search = {};
    for (const [input, expected] of [
      ['Install IM Service', 'Install IM Service'],
      ['v16.x Release Notes', 'v16.x Release Notes'],
      ['v12.x is EOL', 'v12.x is EOL'],
      ['Call History', 'Call History'],
      ['retransmission', 'retransmission'], // body only
      ['firewalld', 'Configuring Firewall Rules'],
      ['POST /network', 'POST /network'],
      ['Retrieve network configurations', 'Retrieve network configurations'],
    ]) {
      await cdp.evalJson("document.querySelector('.navbar__search-input').select()");
      await cdp.send('Input.insertText', {text: input});
      const found = await waitForCondition(cdp,
        `document.querySelector('.navbar__search')?.innerText.includes(${JSON.stringify(expected)})`,
        10000, 50);
      results.search[input] = found;
      assert(found, 'Missing quick search result for ' + input);
    }
    assert(await cdp.evalJson(`
      const paths = performance.getEntriesByType('resource').map(r => new URL(r.name).pathname);
      return paths.filter(p => p === '/search-catalog-v1.json').length === 1 &&
        !paths.includes('/search-index.json');
    `), 'Quick search should share one compact title catalog');
    await pressKey('Enter', 'Enter', 13);
    assert(await waitForCondition(cdp, "location.pathname.endsWith('/retrieve-network-configurations')"),
      'Search selection must open the exact API operation');
    await cdp.send('Page.navigate', {url: `${BASE_URL}/search?q=Overview`});
    assert(await waitForCondition(cdp, `
      ['/portsip-communications-solution/portsip-pbx-administration-guide/overview',
        '/v16.x-maintenance-mode/overview'].every(path =>
          Array.from(document.querySelectorAll('article h2 a')).some(a => a.pathname === path))`),
      'Full search must preserve distinct pages with identical titles');
    await cdp.send('Page.navigate', {url: `${BASE_URL}/search?q=retransmission`});
    assert(await waitForCondition(cdp, `
      Array.from(document.querySelectorAll('article h2 a')).some(a =>
        a.pathname.endsWith('/user-manual-for-windows') && a.hash === '#audio-and-video-functions')`),
      'Full text hit must link to its original heading');
    assert(!pageErrors.length && !pageFailedReqs.length && !pageExternalReqs.length,
      `Homepage requests or browser errors: ${JSON.stringify({pageErrors, pageFailedReqs, pageExternalReqs})}`);
    resetTrackers();

    const waitScalarReady = async () => {
      const ok = await waitForCondition(
        cdp,
        `document.querySelectorAll('[id^="api-"], a[href^="#tag/"], a[href="#models"]').length > 5`,
        25000,
      );
      if (ok) await sleep(1800);
      return ok;
    };

    const measureScalarHash = async (expectedHash) =>
      cdp.evalJson(`
        const want = ${JSON.stringify(expectedHash)};
        const esc = CSS.escape(want);
        const target =
          document.querySelector('[id="' + esc + '"]') ||
          document.getElementById(want) ||
          document.querySelector('[id$="/' + esc + '"]');
        const rect = target ? target.getBoundingClientRect() : null;
        return {
          pathname: window.location.pathname,
          hash: window.location.hash,
          scrollY: Math.round(window.scrollY),
          targetFound: Boolean(target),
          targetId: target?.id || null,
          targetRectTop: rect ? Math.round(rect.top) : null,
          targetRectHeight: rect ? Math.round(rect.height) : null,
          inViewportNearTop: rect ? (rect.top >= -150 && rect.top <= 450 && rect.height > 0) : false,
          hasDeployModal: (document.body.innerText || '').includes('Deploy your API on Scalar'),
          hasAskAiBtn: Array.from(document.querySelectorAll('button')).some(b => /ask ai/i.test(b.textContent || '')),
        };
      `);

    // 1. Independent fixtures for 5 representative legacy API deep links (direct open + F5 reload)
    const deepFixtures = [
      {
        name: 'v22.9.2 operation: Retrieve Network Configurations',
        path: '/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations',
        expectedHash: 'tag/administration/GET/network',
        screenshot: 'e2e-scalar-op-network.png',
      },
      {
        name: 'v22.9.2 guide: Schema',
        path: '/development-portsip/rest-apis/version-22.9.2/get-started/schema',
        expectedHash: 'description/schema',
      },
      {
        name: 'v22.9.2 model-index: Models',
        path: '/development-portsip/rest-apis/version-22.9.2/models',
        expectedHash: 'models',
      },
      {
        name: 'v22.9 tag: Administrations',
        path: '/development-portsip/rest-apis/version-22.9/administrations',
        expectedHash: 'tag/administration',
      },
      {
        name: 'v22.9 model-index: Models',
        path: '/development-portsip/rest-apis/version-22.9/models',
        expectedHash: 'models',
      },
    ];

    for (const fx of deepFixtures) {
      resetTrackers();
      await cdp.send('Page.navigate', { url: `${BASE_URL}${fx.path}` });
      const loaded1 = await waitScalarReady();
      const initial = await measureScalarHash(fx.expectedHash);

      if (fx.screenshot && SCREENSHOT_DIR) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(SCREENSHOT_DIR, fx.screenshot),
          Buffer.from(shot.data, 'base64'),
        );
      }

      await cdp.send('Page.reload', { ignoreCache: true });
      const loaded2 = await waitScalarReady();
      const afterReload = await measureScalarHash(fx.expectedHash);

      for (const [phase, loaded, st] of [
        ['initial', loaded1, initial],
        ['afterReload', loaded2, afterReload],
      ]) {
        assert(loaded, `[${fx.name} ${phase}] Scalar did not finish loading`);
        assert(st.pathname === fx.path, `[${fx.name} ${phase}] pathname mismatch: ${st.pathname}`);
        assert(
          st.hash === `#${fx.expectedHash}`,
          `[${fx.name} ${phase}] hash mismatch: got=${st.hash} want=#${fx.expectedHash}`,
        );
        assert(st.targetFound, `[${fx.name} ${phase}] target element not found for ${fx.expectedHash}`);
        assert(
          st.inViewportNearTop,
          `[${fx.name} ${phase}] target not scrolled near viewport top (top=${st.targetRectTop})`,
        );
        assert(!st.hasDeployModal, `[${fx.name} ${phase}] Scalar Deploy modal appeared`);
        assert(!st.hasAskAiBtn, `[${fx.name} ${phase}] Scalar Ask AI button appeared`);
      }
      assert(pageErrors.length === 0, `[${fx.name}] console errors: ${pageErrors.join('; ')}`);
      assert(pageFailedReqs.length === 0, `[${fx.name}] failed reqs: ${pageFailedReqs.join('; ')}`);
      assert(pageExternalReqs.length === 0, `[${fx.name}] external CDN reqs: ${pageExternalReqs.join('; ')}`);

      results.scalarDeepLinks.push({
        name: fx.name,
        expectedPath: fx.path,
        expectedHash: fx.expectedHash,
        initial,
        afterReload,
        errors: [...pageErrors],
        failedReqs: [...pageFailedReqs],
        externalReqs: [...pageExternalReqs],
      });
    }

    // 2. Continuous Navigation, Explicit-Hash Reload, Browser Back & SMS Switch (P0-1 + P1)
    resetTrackers();
    const navPath =
      '/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations';
    await cdp.send('Page.navigate', { url: `${BASE_URL}${navPath}` });
    assert(await waitScalarReady(), '[P0-1] Initial page failed to load');
    const step1Get = await measureScalarHash('tag/administration/GET/network');
    assert(
      step1Get.hash === '#tag/administration/GET/network' && step1Get.inViewportNearTop,
      `[P0-1] Initial GET /network did not focus: ${JSON.stringify(step1Get)}`,
    );

    const clickedPost = await cdp.evalJson(`
      const link = document.querySelector('a[href="#tag/administration/POST/network"]');
      if (!link) return false;
      link.click();
      return true;
    `);
    assert(clickedPost, '[P0-1] Sidebar link for POST /network not found');
    await sleep(2000);
    const step2Post = await measureScalarHash('tag/administration/POST/network');
    assert(
      step2Post.hash === '#tag/administration/POST/network' && step2Post.inViewportNearTop,
      `[P0-1] Clicking POST /network failed/bounced: ${JSON.stringify(step2Post)}`,
    );

    await cdp.send('Page.reload', { ignoreCache: true });
    assert(await waitScalarReady(), '[P0-1] Reload on explicit POST hash failed to load');
    const step3ReloadPost = await measureScalarHash('tag/administration/POST/network');
    assert(
      step3ReloadPost.hash === '#tag/administration/POST/network' && step3ReloadPost.inViewportNearTop,
      `[P0-1] F5 reload did not preserve POST /network: ${JSON.stringify(step3ReloadPost)}`,
    );

    const clickedModels = await cdp.evalJson(`
      const link = document.querySelector('a[href="#models"]');
      if (!link) return false;
      link.click();
      return true;
    `);
    assert(clickedModels, '[P0-1] Sidebar link for #models not found');
    await sleep(1500);
    const step4Models = await measureScalarHash('models');
    assert(
      step4Models.hash === '#models' && step4Models.targetFound && step4Models.inViewportNearTop,
      `[P0-1] Clicking Models failed/bounced: ${JSON.stringify(step4Models)}`,
    );

    // Browser Back -> MUST preserve POST hash AND scroll target back into viewport!
    await cdp.evalJson(`window.history.back();`);
    await sleep(1500);
    const step5Back = await measureScalarHash('tag/administration/POST/network');
    assert(
      step5Back.hash === '#tag/administration/POST/network' &&
        step5Back.targetFound &&
        step5Back.inViewportNearTop &&
        step5Back.scrollY > 0,
      `[P0-1] Browser Back failed viewport/hash check: ${JSON.stringify(step5Back)}`,
    );
    assert(pageErrors.length === 0, `[P0-1] console errors: ${pageErrors.join('; ')}`);
    assert(pageFailedReqs.length === 0, `[P0-1] failed HTTP reqs: ${pageFailedReqs.join('; ')}`);
    assert(pageExternalReqs.length === 0, `[P0-1] external reqs: ${pageExternalReqs.join('; ')}`);

    // Second continuous-navigation sample: SMS/MMS operation -> switch & verify viewport + HTTP!
    resetTrackers();
    const smsPath =
      '/development-portsip/rest-apis/version-22.9.2/sms-mms/retrieve-a-sms-mms-service';
    await cdp.send('Page.navigate', { url: `${BASE_URL}${smsPath}` });
    assert(await waitScalarReady(), '[P0-1 SMS] SMS page failed to load');
    const smsClick = await cdp.evalJson(`
      const initialHash = window.location.hash;
      const otherLink = Array.from(document.querySelectorAll('a[href^="#tag/smsmms/"]'))
        .find(a => a.getAttribute('href') && a.getAttribute('href') !== initialHash);
      if (!otherLink) return { found: false, initialHash };
      const targetHref = otherLink.getAttribute('href');
      otherLink.click();
      return { found: true, initialHash, targetHref };
    `);
    assert(smsClick.found, '[P0-1 SMS] Could not find sibling SMS/MMS operation link');
    await sleep(1800);
    const smsTargetHash = (smsClick.targetHref || '').replace(/^#/, '');
    const smsAfter = smsTargetHash ? await measureScalarHash(smsTargetHash) : { hash: '', targetFound: false, inViewportNearTop: false };
    assert(
      smsAfter.hash === smsClick.targetHref && smsAfter.targetFound && smsAfter.inViewportNearTop,
      `[P0-1 SMS] Sibling SMS switch failed/bounced: ${JSON.stringify(smsAfter)} want=${smsClick.targetHref}`,
    );
    assert(pageErrors.length === 0, `[P0-1 SMS] console errors: ${pageErrors.join('; ')}`);
    assert(pageFailedReqs.length === 0, `[P0-1 SMS] failed HTTP reqs: ${pageFailedReqs.join('; ')}`);
    assert(pageExternalReqs.length === 0, `[P0-1 SMS] external reqs: ${pageExternalReqs.join('; ')}`);

    results.continuousNavigation = {
      step1Get,
      step2Post,
      step3ReloadPost,
      step4Models,
      step5Back,
      smsSwitch: { ...smsClick, after: smsAfter },
    };

    // 3. Live v22.9 (707 ops) vs v22.9.2 (709 ops) spec distinction + Scalar root pages & model expand
    const [spec229, spec2292] = await Promise.all([
      fetch(`${BASE_URL}/openapi/v22.9.json`).then((r) => {
        assert(r.ok, `GET /openapi/v22.9.json returned ${r.status}`);
        return r.json();
      }),
      fetch(`${BASE_URL}/openapi/v22.9.2.json`).then((r) => {
        assert(r.ok, `GET /openapi/v22.9.2.json returned ${r.status}`);
        return r.json();
      }),
    ]);
    const countOps = (s) =>
      Object.values(s.paths || {}).reduce(
        (acc, p) => acc + ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].filter((m) => p?.[m]).length,
        0,
      );
    const ops229 = countOps(spec229);
    const ops2292 = countOps(spec2292);
    const hasCdrIn229 = Boolean(spec229.paths?.['/dataflow/analytics/calls/cdrs']?.post);
    const hasCdrIn2292 = Boolean(spec2292.paths?.['/dataflow/analytics/calls/cdrs']?.post);
    assert(ops229 === 707, `Served v22.9.json ops mismatch: got=${ops229} want=707`);
    assert(ops2292 === 709, `Served v22.9.2.json ops mismatch: got=${ops2292} want=709`);
    assert(!hasCdrIn229, 'Served v22.9.json must NOT contain POST /dataflow/analytics/calls/cdrs');
    assert(hasCdrIn2292, 'Served v22.9.2.json MUST contain POST /dataflow/analytics/calls/cdrs');
    results.specDistinction = { ops229, ops2292, hasCdrIn229, hasCdrIn2292 };

    for (const rootVer of ['22.9.2', '22.9', '22.2']) {
      resetTrackers();
      const rootPath = `/development-portsip/rest-apis/version-${rootVer}`;
      // Verify raw SSR HTML title BEFORE browser JS hydration
      const rawHtmlRes = await fetch(`${BASE_URL}${rootPath}`);
      assert(rawHtmlRes.ok, `[Scalar root v${rootVer}] HTTP status ${rawHtmlRes.status}`);
      const rawHtml = await rawHtmlRes.text();
      const expectedTitle = `PortSIP PBX REST API v${rootVer} | PortSIP Documentation`;
      assert(
        rawHtml.includes(`>${expectedTitle}</title>`),
        `[Scalar root v${rootVer}] SSR HTML missing <title>${expectedTitle}</title>`,
      );

      await cdp.send('Page.navigate', { url: `${BASE_URL}${rootPath}` });
      // Page.navigate can return while the previous Scalar DOM is still visible.
      // The generic layout title is replaced asynchronously after hydration.
      const loaded = await waitForCondition(cdp, `
        location.pathname === ${JSON.stringify(rootPath)} &&
        document.readyState === 'complete' &&
        document.documentElement.dataset.hasHydrated === 'true' &&
        document.querySelectorAll('a[href^="#tag/"]').length > 10 &&
        document.querySelector('.download-button, button[aria-label*="Download"]') &&
        document.title === ${JSON.stringify(expectedTitle)}
      `, 25000);
      // Check again after the initial render to catch titles overwritten on mount.
      if (loaded) await sleep(1800);
      const rootInfo = await cdp.evalJson(`
        return {
          pathname: window.location.pathname,
          documentTitle: document.title,
          tagLinks: document.querySelectorAll('a[href^="#tag/"]').length,
          hasDownloadBtn: Boolean(document.querySelector('.download-button, button[aria-label*="Download"]')),
          hasDeployModal: (document.body.innerText || '').includes('Deploy your API on Scalar'),
          hasAskAiBtn: Array.from(document.querySelectorAll('button')).some(b => /ask ai/i.test(b.textContent || '')),
        };
      `);
      assert(loaded && rootInfo.pathname === rootPath,
        `[Scalar root v${rootVer}] did not finish loading the requested version at ${rootInfo.pathname}`);
      assert(
        rootInfo.documentTitle === expectedTitle,
        `[Scalar root v${rootVer}] document.title mismatch: got="${rootInfo.documentTitle}" want="${expectedTitle}"`,
      );
      assert(rootInfo.tagLinks > 10, `[Scalar root v${rootVer}] too few tag links: ${rootInfo.tagLinks}`);
      assert(rootInfo.hasDownloadBtn, `[Scalar root v${rootVer}] missing JSON download button`);
      assert(!rootInfo.hasDeployModal, `[Scalar root v${rootVer}] Deploy modal appeared`);
      assert(!rootInfo.hasAskAiBtn, `[Scalar root v${rootVer}] Ask AI button appeared`);
      assert(pageErrors.length === 0, `[Scalar root v${rootVer}] console errors: ${pageErrors.join('; ')}`);
      assert(pageFailedReqs.length === 0, `[Scalar root v${rootVer}] failed HTTP reqs: ${pageFailedReqs.join('; ')}`);
      assert(pageExternalReqs.length === 0, `[Scalar root v${rootVer}] external CDN reqs: ${pageExternalReqs.join('; ')}`);

      // On v22.9.2 root, also test expanding a real OpenAPI model schema under Models
      if (rootVer === '22.9.2') {
        const modelInfo = await cdp.evalJson(`
          const modelsLink = document.querySelector('a[href="#models"]');
          if (modelsLink) modelsLink.click();
          await new Promise(r => setTimeout(r, 700));
          const showMore = Array.from(document.querySelectorAll('button')).find(b => /show more/i.test(b.textContent || ''));
          if (showMore) { showMore.click(); await new Promise(r => setTimeout(r, 500)); }
          const idModel = document.querySelector('[id="api-1/models/id-2"], [id$="/models/id-2"]');
          if (!idModel) return { found: false, expandedText: '', hasRoleIdDesc: false };
          const btn = idModel.querySelector('button') || idModel.closest('button') || idModel;
          btn.click();
          await new Promise(r => setTimeout(r, 500));
          const modelsSection = document.querySelector('[id="api-1/models"], [id$="/models"]') || idModel.parentElement;
          const txt = (modelsSection?.textContent || '').replace(/\\s+/g, ' ');
          return {
            found: true,
            expandedText: txt.slice(0, 260),
            hasRoleIdDesc: /unique ID of role/i.test(txt) && /string/i.test(txt),
          };
        `);
        results.modelExpansion = modelInfo;
        assert(
          modelInfo.found && modelInfo.hasRoleIdDesc,
          `[Scalar root v22.9.2] Model schema expansion failed: ${JSON.stringify(modelInfo)}`,
        );
      }

      results.scalarRoots.push({ version: rootVer, loaded, ssrTitleMatched: true, ...rootInfo });
    }

    // 4. All 6 V3.1 Pilot Gate documents
    const pilotDocs = [
      {
        path: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management',
        expectedH1: 'Managing Tenants',
        expectedMinImgs: 2,
      },
      {
        path: '/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management-1',
        expectedH1: 'Password and Sign-In Security',
        expectedMinImgs: 2,
      },
      {
        path: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history',
        expectedH1: 'Call History',
        expectedMinImgs: 3,
      },
      {
        path: '/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr',
        expectedH1: 'CDR',
        expectedMinImgs: 3,
      },
      {
        path: '/development-portsip/call-control-api',
        expectedH1: 'Call Control APIs',
        expectedMinImgs: 0,
        expectedTabs: 7,
        expectCleanBearer: true,
        screenshot: 'e2e-pilot-call-control-api.png',
      },
      {
        path: '/portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.x/install-im-service',
        expectedH1: 'Install IM Service',
        expectedMinImgs: 5,
        expectedWarnings: 1,
        screenshot: 'e2e-pilot-install-im-service.png',
      },
    ];

    for (const doc of pilotDocs) {
      resetTrackers();
      await cdp.send('Page.navigate', { url: `${BASE_URL}${doc.path}` });
      const ready = await waitForCondition(
        cdp,
        `document.querySelector('article h1') && window.location.pathname === ${JSON.stringify(doc.path)}`,
        15000,
      );
      assert(ready, `[Pilot ${doc.path}] page did not render article h1 in time`);
      await sleep(600);

      const info = await cdp.evalJson(`
        const h1 = document.querySelector('article h1')?.textContent?.trim() || '';
        await document.fonts.ready;
        const paragraph = getComputedStyle(document.querySelector('article p'));
        const heading = getComputedStyle(document.querySelector('article h1'));
        const section = getComputedStyle(document.querySelector('aside .kb-section h2'));
        const loaded = family => [...document.fonts].some(f => f.family.includes(family) && f.status === 'loaded');
        const readingFont = paragraph.fontFamily.includes('Inter Variable') &&
          paragraph.fontSize === '16px' && paragraph.lineHeight === '24px' &&
          heading.fontFamily.includes('Titillium Web') && heading.fontWeight === '600' &&
          section.fontFamily.includes('Inter Variable') && section.fontSize === '13px' &&
          section.fontWeight === '600' && loaded('Inter Variable') && loaded('Titillium Web');
        const imgEls = Array.from(document.querySelectorAll('article img'));
        for (const img of imgEls) {
          img.loading = 'eager';
          img.scrollIntoView({ behavior: 'instant', block: 'center' });
          if (!img.complete) {
            await new Promise((resolve) => {
              const done = () => resolve();
              img.addEventListener('load', done, { once: true });
              img.addEventListener('error', done, { once: true });
              setTimeout(done, 4000);
            });
          }
        }
        window.scrollTo(0, 0);
        await new Promise((r) => setTimeout(r, 150));
        const imgs = imgEls.map(img => ({
          src: img.getAttribute('src'),
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        }));
        const bodyText = document.querySelector('article')?.textContent || '';
        return {
          pathname: window.location.pathname,
          h1,
          readingFont,
          imgCount: imgs.length,
          allImgsLoaded: imgs.every(i => i.complete && i.naturalWidth > 0),
          brokenImgs: imgs.filter(i => !i.complete || i.naturalWidth === 0),
          hasRawGitbook: bodyText.includes('{%') || bodyText.includes('<mark'),
          hasBrokenBearer: bodyText.includes('Bearer &lt;token&gt;'),
          hasCleanBearer: bodyText.includes('Bearer <token>'),
          tabsContainers: document.querySelectorAll('article ul.tabs').length,
          warningAdmonitions: document.querySelectorAll('article .theme-admonition-warning, article .alert--warning').length,
          codeBlocks: document.querySelectorAll('article pre code').length,
        };
      `);

      let tabSwitchOk = null;
      if (doc.expectedH1 === 'Install IM Service') {
        const appLinks = await cdp.evalJson(`
          const groups = [...document.querySelectorAll('aside nav.menu > ul > li')];
          const app = groups.find(li => li.querySelector('a')?.textContent.trim() === 'App Guides');
          app?.querySelector('a')?.click();
          await new Promise(r => setTimeout(r, 500));
          return [...(app?.querySelectorAll('a[href^="/apps-guides/"]') || [])]
            .map(a => a.getAttribute('href'));
        `);
        const expected = ['summary-of-changes', 'portsip-one-desktop-app', 'portsip-one-mobile-app',
          'portsip-one-for-microsoft-teams', 'portsip-softphone'];
        assert(appLinks.length === expected.length &&
          expected.every(slug => appLinks.includes('/apps-guides/' + slug)), 'App Guides navigation');
      }
      assert(info.readingFont, `[Pilot ${doc.path}] Local Inter body (16/24), section headings and Titillium Web titles`);
      if (doc.expectedTabs) {
        tabSwitchOk = await cdp.evalJson(`
          const tab400 = Array.from(document.querySelectorAll('article ul.tabs li[role="tab"]'))
            .find(li => li.textContent?.trim() === '400');
          if (!tab400) return { found: false, switched: false };
          tab400.click();
          await new Promise(r => setTimeout(r, 150));
          return { found: true, switched: tab400.getAttribute('aria-selected') === 'true' };
        `);
        assert(info.tabsContainers === doc.expectedTabs, `[Pilot ${doc.path}] tabs count=${info.tabsContainers} want=${doc.expectedTabs}`);
        assert(tabSwitchOk?.found && tabSwitchOk?.switched, `[Pilot ${doc.path}] 400 tab switch failed`);
      }
      if (doc.expectCleanBearer) {
        assert(info.hasCleanBearer && !info.hasBrokenBearer, `[Pilot ${doc.path}] Bearer <token> rendering check failed`);
      }
      if (doc.expectedWarnings) {
        assert(info.warningAdmonitions >= doc.expectedWarnings, `[Pilot ${doc.path}] missing warning admonition`);
      }

      assert(info.h1 === doc.expectedH1, `[Pilot ${doc.path}] H1 mismatch: got="${info.h1}" want="${doc.expectedH1}"`);
      assert(info.imgCount >= doc.expectedMinImgs, `[Pilot ${doc.path}] imgCount=${info.imgCount} < ${doc.expectedMinImgs}`);
      assert(info.allImgsLoaded, `[Pilot ${doc.path}] broken images: ${JSON.stringify(info.brokenImgs)}`);
      assert(!info.hasRawGitbook, `[Pilot ${doc.path}] raw GitBook syntax leak`);
      assert(pageErrors.length === 0, `[Pilot ${doc.path}] console errors: ${pageErrors.join('; ')}`);
      assert(pageFailedReqs.length === 0, `[Pilot ${doc.path}] failed reqs: ${pageFailedReqs.join('; ')}`);
      assert(pageExternalReqs.length === 0, `[Pilot ${doc.path}] external CDN reqs: ${pageExternalReqs.join('; ')}`);

      if (doc.screenshot && SCREENSHOT_DIR) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(SCREENSHOT_DIR, doc.screenshot),
          Buffer.from(shot.data, 'base64'),
        );
      }

      results.pilotDocs.push({
        expectedPath: doc.path,
        expectedH1: doc.expectedH1,
        h1Match: info.h1 === doc.expectedH1,
        tabSwitchOk,
        ...info,
        errors: [...pageErrors],
        failedReqs: [...pageFailedReqs],
        externalReqs: [...pageExternalReqs],
      });
    }


    // Check the desktop manual filter and controls without sending a query
    // to the network or changing the system clipboard.
    const hasFilter = await waitForCondition(cdp, "document.querySelector('aside .kb-filter input')");
    assert(hasFilter, 'Manual title filter');
    if (hasFilter) {
      await cdp.evalJson("document.querySelector('aside .kb-filter input').focus()");
      await cdp.send('Input.insertText', {text: 'install im service'});
      const filtered = await waitForCondition(cdp, `
        Array.from(document.querySelectorAll('aside .menu__link')).some(a =>
          a.getAttribute('href') === location.pathname && a.offsetHeight > 0) &&
        !Array.from(document.querySelectorAll('aside .menu__link')).some(a =>
          a.textContent.trim() === 'App Guides')`);
      assert(filtered, 'Filter keeps the matched article and its parents');
        assert(await cdp.evalJson(`return Array.from(document.querySelectorAll('aside .kb-section h2'))
          .some(h => h.textContent === 'Installation and upgrades') &&
          !document.querySelector('aside .kb-section + .kb-section, aside .kb-section:last-child')`),
        'Filter hides empty groups and keeps the section heading');
      await pressKey('Escape','Escape',27);
      await cdp.send('Input.insertText', {text: 'PBX administration'});
      // "PBX administration" also matches the guide's index title. Check both
        // matches and chapter order, allowing new articles to match too.
        const required = ['Getting started', 'PortSIP PBX Administration Guide', 'PBX administration',
          '2 PortSIP PBX Management', '3 Tenant Management', '4 Phone Device Management', '5 User Management'];
        assert(await waitForCondition(cdp, `Array.from(document.querySelectorAll('aside .theme-doc-sidebar-menu > li'),
          li => li.querySelector('h2, .menu__link')?.textContent.trim())
          .filter(label => ${JSON.stringify(required)}.includes(label)).join('|') === ${JSON.stringify(required.join('|'))}`),
        'Title and section matches retain their respective headings and chapters');
      await pressKey('Escape','Escape',27);
      assert(await waitForCondition(cdp, `document.querySelector('aside .kb-filter input').value === '' &&
        Array.from(document.querySelectorAll('aside .menu__link')).some(a => a.textContent.trim() === 'App Guides')`),
      'Clear the filter with Escape');
    }
    // Check the compiled cascade in both themes. Optimizers can regroup
    // equal-specificity custom properties and silently break dark mode.
    const palette = await cdp.evalJson(`
      const root = document.documentElement;
      const original = root.dataset.theme;
      try {
        return ['light', 'dark'].map(theme => {
          root.dataset.theme = theme;
          const styles = getComputedStyle(root);
          const read = key => styles.getPropertyValue('--kb-' + key).trim().toLowerCase();
          return [read('accent'), read('text'), read('surface')].join('/');
        });
      } finally {
        if (original == null) delete root.dataset.theme;
        else root.dataset.theme = original;
      }
    `);
    assert(palette[0] === '#3884ff/#202124/#fff' && palette[1] === '#5699ff/#e7e8ec/#242526',
      'Manual light and dark palettes ' + JSON.stringify(palette));
    const docStyles = await cdp.evalJson(`
      const box = document.querySelector('article .kb-callout.kb-warning');
      const inline = document.querySelector('article :not(pre) > code');
      const pre = document.querySelector('article pre');
      const copy = document.querySelector('.kb-code-actions button[title="Copy"]');
      return {
        callout: box && getComputedStyle(box).borderLeftWidth,
        icon: box && getComputedStyle(box.querySelector('.kb-symbol')).maskImage !== 'none',
        code: inline && getComputedStyle(inline).borderRadius,
        copy: copy && copy.getBoundingClientRect().bottom <= pre.getBoundingClientRect().top + 1,
        literal: !document.querySelector('article pre .kb-symbol'),
      };
    `);
    results.documentationStyles = docStyles;
    assert(docStyles.callout === '4px' && docStyles.icon && docStyles.code === '5px' &&
      docStyles.copy && docStyles.literal, 'Callout and command styling ' + JSON.stringify(docStyles));

    // Exercise the actual Home link from a document, including the mobile
    // primary menu reached via "Back to main menu" on docs pages.
    results.homeNavigation = [];
    for (const width of [1440, 1280, 1024, 997, 390]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width, height: 850, deviceScaleFactor: 1, mobile: false,
      });
      const layout = await cdp.evalJson(`
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const nav = document.querySelector('.navbar__inner');
        const links = [...nav.querySelectorAll('.navbar__items > a.navbar__link')].slice(0, 7);
        const search = nav.querySelector('.navbar__search-input').getBoundingClientRect();
        const rects = links.map(a => a.getBoundingClientRect());
        return {
          width: innerWidth,
          overflow: nav.scrollWidth > nav.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth,
          first: links.slice(0,2).map(a => a.textContent.trim()).join(','),
          visible: rects.filter(r => r.width > 0).length,
          aligned: rects.every(r => Math.abs(r.y - rects[0].y) < 2 && r.bottom <= nav.getBoundingClientRect().bottom + 1),
          font: getComputedStyle(links[0]).fontSize,
          searchRight: Math.round(search.right),
          searchVisible: search.width > 0 && search.right <= innerWidth,
        };
      `);
      results.homeNavigation.push(layout);
      assert(!layout.overflow && layout.searchVisible && layout.first === 'Home,PBX Guide' &&
        (width < 997 ? layout.visible === 0 :
          layout.visible === 7 && layout.aligned && layout.font === '16px'),
        'Navbar layout ' + JSON.stringify(layout));
    }
    await cdp.evalJson("document.querySelector('button.navbar__toggle').click()");
    assert(await waitForCondition(cdp, "document.querySelector('.navbar-sidebar__back')"),
      'Mobile article sidebar');
    assert(await waitForCondition(cdp, "document.querySelector('.navbar-sidebar .kb-section h2')?.textContent === 'Getting started'"),
      'Mobile topic headings');
    await cdp.evalJson("document.querySelector('.navbar-sidebar__back')?.click()");
    assert(await waitForCondition(cdp, `(() => {
      const links = [...document.querySelectorAll('.navbar-sidebar a.menu__link')];
      const rect = links[0]?.getBoundingClientRect();
      return links[0]?.textContent.trim() === 'Home' && links[0].getAttribute('href') === '/' &&
        links[1]?.textContent.trim() === 'PBX Guide' && rect.left >= 0 && rect.right <= innerWidth;
    })()`), 'Home must precede PBX Guide in the visible mobile menu');
    await cdp.evalJson("document.querySelector('.navbar-sidebar a.navbar-item-home')?.click()");
    const onHome = `location.pathname === '/' && document.querySelector('header.hero h1') &&
      document.querySelector('.navbar__items .navbar-item-home.navbar__link--active')`;
    assert(await waitForCondition(cdp, onHome), 'Mobile Home navigation');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1024, height: 850, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.evalJson("document.querySelector('.navbar__items .navbar-item-pbx').click()");
    assert(await waitForCondition(cdp, `location.pathname !== '/' && document.querySelector('article h1') &&
      !document.querySelector('.navbar-item-home.navbar__link--active')`), 'PBX Guide navigation');
    await cdp.evalJson("document.querySelector('.navbar__items .navbar-item-home').click()");
    assert(await waitForCondition(cdp, onHome), 'Desktop Home navigation');
    console.log(JSON.stringify(results, null, 2));

    if (failures.length > 0) {
      console.error(`\nPHASE 2 BROWSER E2E FAILED (${failures.length} failure(s)):`);
      for (const f of failures) console.error(`  - ${f}`);
      process.exitCode = 1;
      return;
    }
    console.log('\nPHASE 2 BROWSER E2E PASSED (0 failures).');
  } finally {
    await cdp?.close();
    try {
      chrome.kill();
    } catch {}
    await sleep(300);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
