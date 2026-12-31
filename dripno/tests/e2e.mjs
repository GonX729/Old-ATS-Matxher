// End-to-end checks against a running server. usage: npm run build && npm start, then npm run test:e2e
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }
const base = process.env.BASE_URL ?? 'http://localhost:3000';
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: process.env.CHROME_PATH });
let failed = 0;

async function check(name, opts, fn) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...opts });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  page.setDefaultTimeout(60000);
  const t = Date.now();
  try {
    await fn(page, ctx);
    assert.deepEqual(problems, [], 'no console or page errors');
    console.log(`ok    ${name} (${Date.now() - t} ms)`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`);
  }
  await ctx.close();
}
const piece = (page, text) => page.locator('.piece', { hasText: text });
const noOverflow = async (page) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');

const shopping = [
  check('filters narrow the shop', {}, async (page) => {
    await page.goto(`${base}/?stills`);
    assert.equal(await page.locator('.piece').count(), 5);
    await page.getByRole('button', { name: 'Clothing' }).click();
    assert.equal(await page.locator('.piece').count(), 2);
    await page.getByRole('button', { name: 'Footwear' }).click();
    assert.equal(await page.locator('.piece').count(), 3);
    await page.getByRole('button', { name: 'Everything' }).click();
    await page.getByLabel('Size').selectOption('XL');
    assert.equal(await page.locator('.count').innerText(), '2 pieces');
  }),
  check('size is required, bag adds up and survives a reload', {}, async (page) => {
    await page.goto(`${base}/?stills`);
    await piece(page, 'Racing red').click();
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await page.getByText('Choose a size to add this to your bag.').waitFor();
    await page.locator('.sizes label', { hasText: '9' }).click();
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await page.getByRole('button', { name: 'View bag' }).click();
    assert.match(await page.locator('.total').innerText(), /13,998/);
    await page.reload();
    await page.getByRole('button', { name: 'Bag, 2 items' }).click();
    await page.getByRole('button', { name: /One fewer/ }).click();
    assert.match(await page.locator('.total').innerText(), /6,999/);
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByText('Nothing in here yet.').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog').count(), 0);
  }),
  check('order form validates and never claims the order was placed', {}, async (page) => {
    await page.goto(`${base}/?stills`);
    await piece(page, 'Signal Shell').click();
    await page.locator('.sizes label', { hasText: /^L$/ }).click();
    await page.getByRole('button', { name: 'Add to bag' }).click();
    await page.getByRole('button', { name: 'View bag' }).click();
    await page.getByRole('button', { name: 'Continue to order' }).click();
    await page.getByRole('button', { name: 'Review order' }).click();
    assert.equal(await page.locator('.checkout .error').count(), 4);
    await page.getByLabel('Full name').fill('Test Shopper');
    await page.getByLabel('Phone').fill('call me maybe');
    await page.getByRole('button', { name: 'Review order' }).click();
    await page.getByText('Enter a phone number').waitFor();
    await page.getByLabel('Phone').fill('+91 (900) 000-0000');
    await page.getByLabel('Delivery address').fill('1 Example Road');
    await page.getByLabel('PIN code').fill('110001');
    await page.getByRole('button', { name: 'Review order' }).click();
    await page.getByText('This order has not been placed.').waitFor();
    assert.match(await page.locator('.summary pre').innerText(), /1 × Signal Shell, Black, size L/);
  }),
  check('reduced motion gets the stills, with an opt-in', { reducedMotion: 'reduce' }, async (page) => {
    await page.goto(base);
    await page.getByRole('heading', { name: 'After hours' }).waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
    assert.equal(await page.locator('.still').count(), 4);
    assert.ok(await page.getByRole('button', { name: 'Play the moving version' }).isVisible());
  }),
  check('no WebGL falls back to the stills', {}, async (page) => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : get.call(this, t, ...a); };
    });
    await page.goto(base);
    await page.locator('.still').first().waitFor();
  }),
  check('phone layout does not scroll sideways', { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }, async (page) => {
    await page.goto(`${base}/?stills`);
    await noOverflow(page);
    await piece(page, 'Stack Cargo').click();
    assert.ok(await page.getByRole('button', { name: 'Close' }).isVisible());
    await noOverflow(page);
  }),
];
await Promise.all(shopping);

await check('film scrubs through every scene and back', { viewport: { width: 480, height: 300 } }, async (page) => {
  await page.goto(`${base}/?q=low`);
  await page.waitForSelector('.canvas.is-ready');
  const seek = (p) => page.evaluate((q) => { const el = document.getElementById('film'); window.scrollTo(0, el.offsetTop + q * (el.offsetHeight - innerHeight)); }, p);
  const on = (text) => page.locator('.panel.is-on', { hasText: text }).waitFor();
  await on('built for the streets');
  await seek(0.25);
  await on('Vector low-top');
  await page.locator('.swatches label').nth(1).click();
  assert.equal(await page.locator('.swatches output').innerText(), 'Black and white');
  await seek(0.44);
  await on('Laces');
  await page.waitForFunction(() => Number(document.getElementById('note-upper').style.opacity) > 0.9);
  await page.locator('#note-upper').click();
  assert.equal(await page.locator('#note-upper').getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Back to all parts' }).click();
  await page.getByRole('button', { name: 'Assembled' }).click();
  await page.waitForFunction(() => document.getElementById('notes').style.visibility === 'hidden');
  await seek(0.8);
  await on('Oversized hooded jacket');
  await seek(0.95);
  await on('Shop the drop');
  await seek(0.0);
  await on('built for the streets');
});
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
