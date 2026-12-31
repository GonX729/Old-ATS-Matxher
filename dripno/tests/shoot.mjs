// Capture film frames. usage: node tests/shoot.mjs <outDir> <WxH> <tier> <p,p,p> [scale]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const [out, wh, tier, ps, scale = '1'] = process.argv.slice(2);
const [width, height] = wh.split('x').map(Number);
const base = process.env.BASE_URL ?? 'http://localhost:3100';
fs.mkdirSync(out, { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: process.env.CHROME_PATH });
const page = await b.newPage({ viewport: { width, height }, deviceScaleFactor: Number(scale) });
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text()) && console.log(m.type(), m.text().slice(0, 400)));
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
page.on('requestfailed', (r) => console.log('FAILED', r.url()));
const t0 = Date.now();
await page.goto(`${base}/?q=${tier}&capture`);
await page.waitForSelector('.canvas.is-ready', { timeout: 150000 });
console.log('ready', Date.now() - t0, 'ms');
const settle = () => page.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n > 4 ? r() : requestAnimationFrame(f)); f(); }));
for (const p of ps.split(',').map(Number)) {
  await page.evaluate((q) => { const el = document.getElementById('film'); window.scrollTo(0, el.offsetTop + q * (el.offsetHeight - innerHeight)); }, p);
  await settle();
  if (process.env.PLAIN) await page.addStyleTag({ content: '.overlay,.nav{display:none!important}.poster{display:none!important}' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${String(Math.round(p * 1000)).padStart(4, '0')}.png`, timeout: 90000 });
}
console.log('done', Date.now() - t0, 'ms');
await b.close();
