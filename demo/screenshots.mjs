// Makes the screenshots in docs/images from demo/phone.html, with headless Chrome (no npm packages needed).
//
//   1. Serve the folder that holds this repository AND a clone of mijn-huis-header side by side (the same layout as
//      GitHub Pages, so the house drawings come from the same origin and light pictures are detected):
//        python3 -m http.server 8000          (from the parent folder)
//   2. In another terminal:
//        node demo/screenshots.mjs http://localhost:8000/ha-glass-dashboard
//      (ONLY=<regex> shoots only the files that match, for example ONLY=house-)
//
// Serving just this repository works too (node demo/screenshots.mjs http://localhost:8000); the drawings then come
// from mijn-huis-header's GitHub Pages, and light (snowy) drawings keep dark cards.
// Needs Node 22 or newer (built-in WebSocket) and Google Chrome or Chromium. Set CHROME to its path if it is not in
// the usual place. The aurora is captured with reduced motion, so its blobs sit at their starting positions.
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] || 'http://localhost:8000').replace(/\/$/, '');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'docs', 'images');
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((p) => { try { readFileSync(p, { flag: 'r' }); return true; } catch (e) { return false; } });
if (!CHROME) { console.error('Chrome not found: set CHROME=/path/to/chrome'); process.exit(1); }

const W = 390, H = 844, SCALE = 2;
// path to an element inside the demo dashboard (through the shadow roots)
const VIEW = `document.querySelector('home-assistant').shadowRoot.querySelector('home-assistant-main').shadowRoot.querySelector('hui-root').shadowRoot.querySelector('#view')`;
// the card close-ups leave out what lies over the page: the header (menu, search, more), the tab bar and the status bar
const HIDE_CHROME = `(() => { const st = document.createElement('style'); st.textContent = '.header, .np-nav { visibility: hidden !important; }';
  ${VIEW}.getRootNode().appendChild(st); document.querySelectorAll('.ios-bar, .ios-home').forEach((e) => { e.style.visibility = 'hidden'; }); })()`;
const SECTION = (i) => `(${VIEW}.querySelector('hui-view:not([np-hidden])').shadowRoot.querySelectorAll('hui-section')[${i}])`;
const SHOTS = [
  { file: 'sheet-low.jpg', q: 'mode=sheet&view=home&house=partlycloudy-dusk&wx=partlycloudy&temp=11&hour=19' },
  { file: 'sheet-high.jpg', q: 'mode=sheet&view=home&house=partlycloudy-dusk&wx=partlycloudy&temp=11&hour=19',
    run: `(() => { const v = ${VIEW}; v.scrollTo({ top: parseFloat(getComputedStyle(v).getPropertyValue('--np-span')) - 1 }); })()` },
  { file: 'page-light.jpg', q: 'mode=page&view=climate&theme=light&hour=12' },
  { file: 'page-scrolled.jpg', q: 'mode=page&view=music&hour=19', run: `${VIEW}.scrollTop = ${VIEW}.scrollHeight` },
  { file: 'page-music.jpg', q: 'mode=page&view=music&hour=19' },
  { file: 'page-climate.jpg', q: 'mode=page&view=climate&hour=19' },
  { file: 'page-vacuum.jpg', q: 'mode=page&view=vacuum&hour=19' },
  // close-ups of the cards
  { file: 'card-thermo.jpg', q: 'mode=page&view=climate&hour=19', clip: SECTION(0) + '.children[1]' },
  { file: 'card-music.jpg', q: 'mode=page&view=speakers&hour=19', clip: SECTION(0) + '.children[0]' },
  { file: 'card-vacuum.jpg', q: 'mode=page&view=vacuum&hour=19', clip: SECTION(0) },
  { file: 'card-music-shelf.jpg', q: 'mode=page&view=music&hour=19', clip: SECTION(0) + '.children[1]' },
];
// the house in several kinds of weather (HOUSES=<comma list> to choose others), each with a greeting to match
const HOUSES = (process.env.HOUSES || 'sunny-day,rainy-dusk,snowy-day,fog-dawn,sunny-night').split(',');
function matchName(slug) {
  const m = slug.match(/^([a-z-]+?)-(dawn|day|dusk|night)$/);
  if (!m) return '';
  const tod = m[2], wx = { snowsun: 'snowy', sleet: 'snowy-rainy' }[m[1]] || (m[1] === 'sunny' && tod === 'night' ? 'clear-night' : m[1]);
  const temp = /snow|sleet/.test(m[1]) ? -1 : m[1] === 'sunny' && tod === 'day' ? 18 : 9;
  return '&wx=' + wx + '&temp=' + temp + '&hour=' + { dawn: 7, day: 13, dusk: 18, night: 23 }[tod];
}
for (const h of HOUSES) SHOTS.push({ file: 'house-' + h + '.jpg', q: 'mode=sheet&view=home&house=' + encodeURIComponent(h) + matchName(h) });
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
// composed images: phones side by side (HERO=<comma list> replaces the overview's phones)
const COMPOSE = [
  { file: 'overview.jpg', list: (process.env.HERO || 'sheet-low.jpg,page-climate.jpg,page-vacuum.jpg,page-music.jpg').split(',') },
  { file: 'weather.jpg', list: HOUSES.map((h) => 'house-' + h + '.jpg') },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = mkdtempSync(join(tmpdir(), 'glass-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--hide-scrollbars',
  '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((res, rej) => {
  let buf = '';
  chrome.stderr.on('data', (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) res(m[1]); });
  chrome.on('exit', (c) => rej(new Error('Chrome exited (' + c + ')')));
  setTimeout(() => rej(new Error('Chrome did not start')), 15000);
});

const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let seq = 0;
const waiting = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && waiting.has(m.id)) { const { res, rej } = waiting.get(m.id); waiting.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
});
const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
  const id = ++seq; waiting.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const page = (m, p) => send(m, p, sessionId);
const evaluate = async (expr) => (await page('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;
await page('Page.enable');
await page('Runtime.enable');
await page('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

mkdirSync(OUT, { recursive: true });
const shoot = async (file, clip) => {
  const params = { format: 'jpeg', quality: 86, captureBeyondViewport: false };
  if (clip) params.clip = clip;
  const { data } = await page('Page.captureScreenshot', params);
  writeFileSync(join(OUT, file), Buffer.from(data, 'base64'));
  console.log('wrote docs/images/' + file);
};
const waitFor = async (expr, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await evaluate(expr).catch(() => false)) return true; await sleep(100); } return false; };

try {
  for (const s of SHOTS) {
    if (ONLY && !ONLY.test(s.file)) continue;
    await page('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: true });
    await page('Page.navigate', { url: BASE + '/demo/phone.html?' + s.q });
    if (!(await waitFor('window.__demoReady === true'))) throw new Error('demo did not load: ' + s.q + ' (is the server running at ' + BASE + '?)');
    await sleep(/mode=sheet/.test(s.q) ? 5000 : 3200);   // glass-sheet's first ticks, icons, fonts (and the animated house's layers)
    if (s.run) { await evaluate(s.run); await sleep(900); }
    const errs = await evaluate('window.__demoErrors');
    if (errs && errs.length) console.warn('  page errors:', errs);
    let clip = null;
    if (s.clip) {
      await evaluate(HIDE_CHROME);
      const r = await evaluate(`(() => { const e = ${s.clip}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
      if (!r) throw new Error('nothing to clip for ' + s.file);
      await sleep(400);
      const r2 = await evaluate(`(() => { const b = ${s.clip}.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; })()`);
      const pad = 12;
      clip = { x: Math.max(0, r2.x - pad), y: Math.max(0, r2.y - pad), width: Math.min(W, r2.w + pad * 2), height: r2.h + pad * 2, scale: 1 };
    }
    await shoot(s.file, clip);
  }

  // the composed images: the phones side by side, with rounded corners, on a dark panel
  for (const c of COMPOSE) {
    if (ONLY && !ONLY.test(c.file)) continue;
    const imgs = c.list.map((f) => 'data:image/jpeg;base64,' + readFileSync(join(OUT, f.trim())).toString('base64'));
    const gap = 28, pw = W, ph = H, pad = 40;
    const hw = pad * 2 + imgs.length * pw + (imgs.length - 1) * gap, hh = pad * 2 + ph;
    await page('Emulation.setDeviceMetricsOverride', { width: hw, height: hh, deviceScaleFactor: 1.5, mobile: false });
    await page('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await evaluate(`(() => { document.documentElement.style.background = '#0d1117';
      document.body.style.cssText = 'margin:0;display:flex;gap:${gap}px;padding:${pad}px;background:radial-gradient(1200px 600px at 20% 0%, #1f2a44, #0d1117 70%)';
      for (const src of ${JSON.stringify(imgs)}) { const i = new Image(); i.src = src; i.style.cssText = 'width:${pw}px;height:${ph}px;border-radius:44px;box-shadow:0 0 0 1px rgba(255,255,255,.12), 0 24px 60px rgba(0,0,0,.5)'; document.body.appendChild(i); }
      return Promise.all([...document.images].map((i) => i.decode())).then(() => true); })()`);
    await shoot(c.file);
  }
} finally {
  ws.close();
  chrome.kill();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}
