// Checks of a screen with help in the REAL app. Keep it OUTSIDE the repository; it uses Playwright
// from `npx` and downloads axe-core to a local file, so no dependency of the project changes.
//
//   1. node mock-backend.mjs    2. npx ng serve ... --proxy-config proxy.conf.cjs
//   3. curl -L https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js -o axe.min.js
//   4. node verify-screen.js <folder for the captures>
//
// Fill CONFIG. A check that fails prints "❌" with the reason; read every one before opening the PR.
const { chromium } = require('playwright');
const fs = require('fs');

const CONFIG = {
  url: 'http://127.0.0.1:4313/<route-of-the-screen>',
  mock: 'http://127.0.0.1:8099',
  readySelector: '<a selector that exists when the screen has loaded>',
  // Label shown in each language -> key of the topic in the dictionaries (<feature>.help.<key>).
  topics: { es: { '<Concepto>': '<key>' }, en: { '<Concept>': '<key>' } },
  buttonLabel: { es: 'Ayuda: ', en: 'Help: ' }, // the aria-label starts with core.helpHint.trigger
  dictionaries: { es: 'src/assets/i18n/es.json', en: 'src/assets/i18n/en.json' },
  dictionaryPath: ['<feature>', 'help'], // where the help texts live inside the dictionaries
  repo: '<absolute path of the repository>',
  axeFile: './axe.min.js',
};

const out = process.argv[2] ?? '.';
const AXE = fs.readFileSync(CONFIG.axeFile, 'utf8');
const dict = lang => CONFIG.dictionaryPath.reduce((n, k) => n[k], JSON.parse(fs.readFileSync(`${CONFIG.repo}/${CONFIG.dictionaries[lang]}`, 'utf8')));
const results = [];
const note = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`); };
const scenario = name => fetch(`${CONFIG.mock}/__scenario?name=${name}`);

async function open(b, opts = {}, storage = {}) {
  const ctx = await b.newContext(opts);
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message.slice(0, 120)));
  await p.goto(CONFIG.url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector(CONFIG.readySelector, { timeout: 60000 });
  await p.waitForTimeout(1800);
  return { ctx, p };
}
const trigger = (p, lang, label) => p.locator(`app-help-hint button[aria-label="${CONFIG.buttonLabel[lang]}${label}"]`).first();
const dialog = p => p.evaluate(() => ({ title: document.querySelector('[role="dialog"]')?.getAttribute('aria-label') ?? null, step: document.querySelector('[role="dialog"] .step')?.textContent.trim() ?? null }));

(async () => {
  const b = await chromium.launch();

  // 1) The text shown, in every language, for every topic and every step, equals the dictionary.
  for (const lang of ['es', 'en']) {
    const { ctx, p } = await open(b, { viewport: { width: 1360, height: 900 } }, { 'tpi.lang': lang });
    const wrong = [];
    for (const [label, key] of Object.entries(CONFIG.topics[lang])) {
      const topic = dict(lang)[key];
      await trigger(p, lang, label).scrollIntoViewIfNeeded();
      await trigger(p, lang, label).click(); await p.waitForTimeout(350);
      for (const step of ['step1', 'step2', 'step3'].filter(s => topic[s])) {
        if ((await dialog(p)).step !== topic[step]) wrong.push(`${key}.${step}`);
        await p.keyboard.press('ArrowRight'); await p.waitForTimeout(120);
      }
      await p.keyboard.press('Escape'); await p.waitForTimeout(350);
    }
    note(`Texts in ${lang} equal the dictionary`, wrong.length === 0, wrong.join(', '));
    await ctx.close();
  }

  // 2) Themes x appearances x widths (and zoom 200 % = 640 px, 400 % = 320 px): the pop fits, no horizontal scroll, axe.
  for (const [theme, appearance] of [['dark', 'arcade'], ['light', 'arcade'], ['dark', 'sober'], ['light', 'sober']]) {
    for (const width of [1360, 640, 320]) {
      const { ctx, p } = await open(b, { viewport: { width, height: 800 } }, { 'generic-ui-theme': theme, 'generic-ui-appearance': appearance });
      const label = Object.keys(CONFIG.topics.es)[0];
      await trigger(p, 'es', label).scrollIntoViewIfNeeded(); await trigger(p, 'es', label).click(); await p.waitForTimeout(400);
      await p.screenshot({ path: `${out}/${theme}-${appearance}-${width}.png` });
      const fits = await p.evaluate(() => { const r = document.querySelector('[role="dialog"]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1; });
      await p.addScriptTag({ content: AXE });
      const mine = await p.evaluate(async () => {
        const res = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag22aa', 'best-practice'] } });
        return res.violations.flatMap(v => v.nodes.filter(n => { const el = document.querySelector(n.target.join(' ')); return el && (el.closest('[role="dialog"]') || el.closest('app-help-hint')); }).map(() => v.id));
      });
      note(`${theme}/${appearance} ${width}px: fits the screen, no horizontal scroll, axe finds nothing in the help`, fits && mine.length === 0, mine.join(', '));
      await ctx.close();
    }
  }

  // 3) Touch, the fade-out, reduced motion, a second help, and the Escape of the page.
  {
    const { ctx, p } = await open(b, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const label = Object.keys(CONFIG.topics.es)[0];
    await trigger(p, 'es', label).tap(); await p.waitForTimeout(400);
    note('Touch: tapping the "i" opens the help', (await dialog(p)).title !== null);
    await p.touchscreen.tap(10, 10); await p.waitForTimeout(500);
    note('Touch: tapping outside closes it', (await dialog(p)).title === null);
    await ctx.close();
  }
  for (const reduced of [false, true]) {
    const { ctx, p } = await open(b, { viewport: { width: 1360, height: 900 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    const label = Object.keys(CONFIG.topics.es)[0];
    await trigger(p, 'es', label).scrollIntoViewIfNeeded(); await trigger(p, 'es', label).click(); await p.waitForTimeout(400);
    await p.evaluate(() => { window.__o = []; const t0 = performance.now(); const tick = () => { const d = document.querySelector('[role="dialog"]'); window.__o.push(d ? +getComputedStyle(d).opacity : null); if (performance.now() - t0 < 500) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await p.keyboard.press('Escape'); await p.waitForTimeout(650);
    const mid = (await p.evaluate(() => window.__o)).filter(o => o !== null && o > 0 && o < 1).length;
    note(reduced ? 'Reduced motion: closes at once' : 'The fade-out really happens', reduced ? mid === 0 : mid >= 2, `intermediate frames: ${mid}`);
    await ctx.close();
  }
  {
    const { ctx, p } = await open(b, { viewport: { width: 1360, height: 900 } });
    const [first, second] = Object.keys(CONFIG.topics.es);
    if (second) {
      await trigger(p, 'es', first).click(); await p.waitForTimeout(350);
      await trigger(p, 'es', second).click(); await p.waitForTimeout(700);
      note('A second help closes the first', (await p.evaluate(() => document.querySelectorAll('[role="dialog"]').length)) === 1);
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
    }
    await p.evaluate(() => { window.__esc = 0; document.addEventListener('keydown', e => e.key === 'Escape' && window.__esc++); });
    await p.keyboard.press('Escape'); await p.waitForTimeout(100);
    note('With the help closed, the Escape of the page reaches everyone', (await p.evaluate(() => window.__esc)) === 1);
    await ctx.close();
  }

  // 4) Extreme data: no help is covered by a neighbour (a link, a badge), nothing overflows, no page errors.
  for (const sc of ['extreme', 'empty', 'error']) {
    await scenario(sc);
    for (const width of [1360, 320]) {
      const { ctx, p } = await open(b, { viewport: { width, height: 800 } });
      const r = await p.evaluate(() => {
        const buttons = [...document.querySelectorAll('app-help-hint button[aria-haspopup]')];
        const covered = buttons.filter(el => { el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !(top === el || el.contains(top)); }).length;
        return { buttons: buttons.length, covered, scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1 };
      });
      note(`Data "${sc}" at ${width}px: no help covered, no overflow, no page errors`, r.covered === 0 && !r.scroll && p.errors.length === 0, JSON.stringify(r));
      await ctx.close();
    }
  }
  await scenario('normal');

  console.log(`\n${results.filter(Boolean).length} of ${results.length} checks OK`);
  await b.close();
})().catch(e => { console.error('ERR', e.message.slice(0, 400)); process.exit(1); });
