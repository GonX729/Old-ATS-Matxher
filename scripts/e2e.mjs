#!/usr/bin/env node
// Browser end-to-end check of the core journeys against a running app (default http://localhost:3000).
// Requires: app running with AUTH_PROVIDER=local (dev magic links), the Phase 1 fixture PDFs in out/.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync } from 'node:fs';
// Uses a project-local or globally installed Playwright (resolved via NODE_PATH).
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const BASE = process.env.E2E_BASE_URL || 'http://localhost:3000';
const SHOTS = 'out/screens';
mkdirSync(SHOTS, { recursive: true });
const results = [];
const pages = [];
const step = async (name, fn) => {
  const t0 = Date.now();
  try { await fn(); results.push(['PASS', name, Date.now() - t0]); console.log(`PASS  ${name}`); }
  catch (e) {
    results.push(['FAIL', name]);
    console.log(`FAIL  ${name}\n      ${e.message.split('\n')[0]}`);
    for (const [i, p] of pages.entries()) await p.screenshot({ path: `${SHOTS}/FAILED-${i}.png`, fullPage: true }).catch(() => {});
    throw e;
  }
};
const expectText = async (page, text, timeout = 20000) => page.getByText(text, { exact: false }).first().waitFor({ timeout });

async function signIn(page, email) {
  await page.getByRole('tab', { name: 'Create account' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill('roledraft-test-pw');
  await page.getByLabel('Confirm password').fill('roledraft-test-pw');
  await page.getByRole('button', { name: 'Create account' }).click();
}

const browser = await chromium.launch();
const stamp = Date.now();
let versionIdA;
try {
  // ---------- Desktop: scenarios 1, 2, 5, 7, 10 ----------
  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await desk.newPage();
  pages.push(page);
  await step('Start: paste description → preview requirements (signed out)', async () => {
    await page.goto(BASE);
    await page.getByRole('heading', { name: 'Tailor your resume', exact: true }).waitFor();
    await page.getByRole('tab', { name: 'Paste description' }).click();
    await page.getByLabel('Job description or hiring post').fill(readFileSync('fixtures/jobs/node-backend-intern.txt', 'utf8'));
    await page.getByRole('button', { name: 'Analyze job' }).click();
    await expectText(page, 'Working knowledge of PostgreSQL');
    await expectText(page, 'Paytrail Labs');
    await expectText(page, 'Rule-based analysis (demo)');
    await page.screenshot({ path: `${SHOTS}/1-start-preview-desktop.png`, fullPage: true });
  });
  await step('Sign in preserves the previewed job while creating a profile', async () => {
    await page.getByRole('button', { name: /Fill profile or upload resume to continue/ }).click();
    await signIn(page, `ananya+${stamp}@example.com`);
    await page.waitForURL((url) => url.pathname === '/profile' && url.searchParams.get('next') === '/continue');
  });
  await step('Import a PDF resume, review, save, return to tailoring', async () => {
    await page.getByTestId('resume-upload').setInputFiles('out/ananya.pdf');
    await expectText(page, 'We found:');
    await page.getByRole('button', { name: 'Load into form' }).click();
    await expectText(page, 'Imported into the form');
    await page.screenshot({ path: `${SHOTS}/2-profile-imported.png`, fullPage: false });
    await page.getByRole('button', { name: 'Save and continue' }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]{36}$/, { timeout: 20000 });
    await expectText(page, 'Paytrail Labs');
  });
  const appUrl = page.url();
  await step('Generate draft: evidence statuses, unsupported PostgreSQL, a focused question', async () => {
    await page.getByRole('button', { name: 'Generate tailored draft' }).click();
    await expectText(page, 'Requirements and your evidence');
    await expectText(page, 'No evidence yet for PostgreSQL');
    await expectText(page, 'configure n8n');
    const preview = await page.getByLabel('Resume preview').innerText();
    if (/PostgreSQL|Docker/.test(preview)) throw new Error('Unsupported technology appeared in the resume preview');
  });
  await step('Answer a question → reviewable bullet → accept + lock', async () => {
    const q = page.locator('form').filter({ hasText: 'configure n8n' });
    await q.getByRole('textbox').fill('I configured an n8n webhook that forwards incoming WhatsApp messages to my Node.js script.');
    await q.getByRole('button', { name: 'Use my answer' }).click();
    const card = page.locator('div.rounded-md').filter({ hasText: 'new bullet' }).filter({ hasText: 'Configured an n8n webhook' }).first();
    await card.waitFor();
    await card.getByRole('button', { name: 'Accept' }).click();
    await card.getByRole('button', { name: 'Lock' }).click();
    await card.getByText('Locked').waitFor();
    await page.getByLabel('Resume preview').getByText('Configured an n8n webhook').waitFor();
    await page.screenshot({ path: `${SHOTS}/3-workspace-desktop.png`, fullPage: false });
  });
  await step('Check PDF text, export, re-export is idempotent, download PDF', async () => {
    await page.getByRole('button', { name: 'Check PDF text' }).click();
    await expectText(page, 'PDF text check passed');
    await page.getByRole('button', { name: 'Compile LaTeX PDF' }).click();
    await expectText(page, 'Version 1 saved');
    await page.getByRole('button', { name: 'Compile LaTeX PDF' }).click();
    await expectText(page, 'Nothing changed since version 1');
    const href = await page.getByTestId('download-pdf-1').getAttribute('href');
    versionIdA = href.split('/')[3];
    const res = await page.request.get(BASE + href);
    const body = await res.body();
    if (res.status() !== 200 || body.subarray(0, 4).toString() !== '%PDF') throw new Error(`bad PDF download ${res.status()}`);
    const cd = res.headers()['content-disposition'];
    if (!/Ananya_Rao_Paytrail_Labs_Backend_Developer_Intern\.pdf/.test(cd)) throw new Error(`unexpected filename: ${cd}`);
    await page.screenshot({ path: `${SHOTS}/4-exported.png`, fullPage: false });
  });
  await step('Locked bullet survives regeneration', async () => {
    await page.getByRole('button', { name: 'Regenerate suggestions' }).click();
    await page.waitForTimeout(1500);
    await page.locator('div.rounded-md').filter({ hasText: 'Configured an n8n webhook' }).getByText('Locked').first().waitFor();
  });
  await step('Second role from the same profile: batch conflict shown first and blocks export until confirmed', async () => {
    await page.goto(BASE);
    await page.getByRole('tab', { name: 'Paste description' }).click();
    await page.getByLabel('Job description or hiring post').fill(readFileSync('fixtures/jobs/frontend-intern.txt', 'utf8'));
    await page.getByRole('button', { name: 'Analyze job' }).click();
    await expectText(page, 'Pixelwise Studio');
    await page.getByRole('button', { name: /Generate & preview updated resume/ }).click();
    await page.waitForURL(/\/applications\/[0-9a-f-]{36}$/);
    await page.getByRole('button', { name: 'Generate tailored draft' }).click();
    await expectText(page, 'The posting accepts the 2027 batch. Your profile says you graduate in 2026.');
    if (!(await page.getByRole('button', { name: 'Compile LaTeX PDF' }).isDisabled())) throw new Error('Export should be blocked before confirming the conflict');
    const firstProject = await page.getByLabel('Resume preview').locator('section', { hasText: 'Projects' }).locator('strong').first().innerText();
    if (!/PlaceMate/.test(firstProject)) throw new Error(`Expected PlaceMate first for frontend role, got ${firstProject}`);
    await page.getByLabel('I’ve read the conflict').check();
    await page.getByRole('button', { name: 'Compile LaTeX PDF' }).waitFor({ state: 'visible' });
    await page.waitForFunction(() => ![...document.querySelectorAll('button')].find((b) => b.textContent === 'Compile LaTeX PDF')?.disabled);
    await page.screenshot({ path: `${SHOTS}/5-conflict.png`, fullPage: false });
  });
  await step('My Applications lists both, with the exported version downloadable', async () => {
    await page.goto(`${BASE}/applications`);
    await expectText(page, 'Backend Developer Intern');
    await expectText(page, 'Frontend Developer Intern');
    await page.getByRole('link', { name: 'Download PDF (v1)' }).waitFor();
    await page.screenshot({ path: `${SHOTS}/6-applications.png`, fullPage: true });
  });
  await step('Editing the master profile does not change the exported version', async () => {
    const before = await (await page.request.get(`${BASE}/api/versions/${versionIdA}/txt`)).text();
    const prof = await (await page.request.get(`${BASE}/api/profile`)).json();
    prof.data.contact.name = 'Ananya Changed';
    const r = await page.request.put(`${BASE}/api/profile`, { data: { data: prof.data, revision: prof.revision }, headers: { 'x-requested-with': 'roledraft' } });
    if (!r.ok()) throw new Error('profile save failed');
    const after = await (await page.request.get(`${BASE}/api/versions/${versionIdA}/txt`)).text();
    if (before !== after || !after.includes('Ananya Rao')) throw new Error('exported version changed');
    await page.goto(appUrl);
    await expectText(page, 'Your profile changed after this draft was made');
  });

  // ---------- Mobile: scenarios 8, 11, 12 ----------
  const mob = await browser.newContext({ ...devices['iPhone 13'] });
  const m = await mob.newPage();
  pages.push(m);
  await step('Mobile: no-employment candidate completes the journey via pasted resume text', async () => {
    await m.goto(BASE);
    await m.getByRole('tab', { name: 'Paste description' }).click();
    await m.getByLabel('Job description or hiring post').fill(readFileSync('fixtures/jobs/frontend-intern.txt', 'utf8'));
    await m.getByRole('button', { name: 'Analyze job' }).click();
    await expectText(m, 'Only 2027 batch students are eligible');
    await m.screenshot({ path: `${SHOTS}/7-mobile-preview.png`, fullPage: false });
    await m.getByRole('button', { name: /Fill profile or upload resume to continue/ }).click();
    await signIn(m, `rohan+${stamp}@example.com`);
    await m.waitForURL((url) => url.pathname === '/profile');
    await m.getByRole('button', { name: 'Paste resume text' }).click();
    await m.getByLabel('Resume text').fill(readFileSync('out/rohan.txt', 'utf8'));
    await m.getByRole('button', { name: 'Read this text' }).click();
    await m.getByRole('button', { name: 'Load into form' }).click();
    await m.getByRole('button', { name: 'Save and continue' }).click();
    await m.waitForURL(/\/applications\/[0-9a-f-]{36}$/);
    await m.getByRole('button', { name: 'Generate tailored draft' }).click();
    await expectText(m, 'Requirements and your evidence');
    if (await m.getByText('Conflict', { exact: true }).count()) throw new Error('2027 candidate should not see a batch conflict');
    await m.screenshot({ path: `${SHOTS}/8-mobile-review.png`, fullPage: false });
    await m.getByRole('tab', { name: 'Preview' }).click();
    const prev = await m.getByLabel('Resume preview').innerText();
    if (/Experience/.test(prev)) throw new Error('Empty Experience section should not render');
    if (!prev.includes("Rohan D'Souza")) throw new Error('Apostrophe in name lost');
    await m.screenshot({ path: `${SHOTS}/9-mobile-preview-tab.png`, fullPage: false });
    await m.getByRole('tab', { name: /Review/ }).click();
    await m.getByRole('button', { name: 'Compile LaTeX PDF' }).click();
    await expectText(m, 'Version 1 saved');
    const overflow = await m.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (overflow) throw new Error('Horizontal page scroll on mobile');
  });
  await step('Another signed-in user cannot download or open the first user’s data', async () => {
    const r = await m.request.get(`${BASE}/api/versions/${versionIdA}/pdf`);
    if (r.status() !== 404) throw new Error(`expected 404, got ${r.status()}`);
    const a = await m.request.get(`${BASE}${new URL(appUrl).pathname.replace('/applications', '/api/applications')}`);
    if (a.status() !== 404) throw new Error(`expected 404 for application, got ${a.status()}`);
    const anon = await browser.newContext();
    const r2 = await anon.request.get(`${BASE}/api/versions/${versionIdA}/pdf`);
    if (r2.status() !== 401) throw new Error(`expected 401 signed out, got ${r2.status()}`);
  });
  await step('Blocked/private link falls back to paste with input preserved', async () => {
    await m.goto(BASE);
    await m.getByRole('tab', { name: 'Job link' }).click();
    await m.getByLabel('Job posting or careers page URL').fill('http://127.0.0.1/admin');
    await m.getByRole('button', { name: 'Analyze job' }).click();
    await expectText(m, 'private or local network');
    await m.getByRole('button', { name: 'Paste original hiring post' }).click();
    await m.getByLabel('Job description or hiring post').waitFor();
    await m.getByRole('tab', { name: 'Job link' }).click();
    if ((await m.getByLabel('Job posting or careers page URL').inputValue()) !== 'http://127.0.0.1/admin') throw new Error('URL input not preserved');
  });
} finally {
  await browser.close();
  const failed = results.filter((r) => r[0] === 'FAIL').length;
  console.log(`\n${results.length - failed}/${results.length} browser steps passed. Screenshots in ${SHOTS}/`);
  process.exitCode = failed ? 1 : 0;
}
