import './setup-db.js';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { withService, withUser, closePool } from '../lib/db/index.js';
import { saveProfile, getProfile, deleteAllData } from '../lib/server/profile.js';
import { createApplication, generate, getApplication, updateReview, answerQuestion, exportVersion, getVersionFile, listApplications, checkPdf, deleteApplication } from '../lib/server/applications.js';
import { requestMagicLink, verifyLocalToken } from '../lib/auth/magic.js';
import { createSessionToken, readSessionToken, safeNext } from '../lib/auth/session.js';
import { extractResumeText } from '../lib/importer/extract.js';
import { parseResumeText } from '../lib/importer/parse-resume.js';
import { AIError } from '../lib/ai/errors.js';
import { normalizeForCheck } from '../lib/latex/check.js';
import { loadProfile, loadJobText } from './helpers.js';
import { buildResumeDoc } from '../lib/resume/build.js';
import { renderResume } from '../lib/latex/pipeline.js';

let A, B;
async function user(email) {
  const r = await withService((c) => c.query('insert into auth.users(email) values ($1) on conflict (email) do update set email = excluded.email returning id', [email]));
  await withService((c) => c.query('delete from public.profiles where user_id = $1', [r.rows[0].id]));
  return r.rows[0].id;
}

beforeAll(async () => {
  await withService((c) => c.query("delete from auth.users where email like '%@test.roledraft'"));
  A = await user('a@test.roledraft');
  B = await user('b@test.roledraft');
});
afterAll(async () => { await closePool(); });

describe('sign-in', () => {
  it('local magic link is single-use and only redirects to same-site paths', async () => {
    const r = await requestMagicLink('New.User@Test.RoleDraft', '/start?resume=1', 'http://localhost:3000');
    expect(r.ok).toBe(true);
    const token = new URL(r.devLink).searchParams.get('token');
    const v = await verifyLocalToken(token);
    expect(v.user.email).toBe('new.user@test.roledraft');
    expect(v.next).toBe('/start?resume=1');
    expect(await verifyLocalToken(token)).toBeNull();
    expect(safeNext('//evil.com')).toBe('/');
    expect(safeNext('https://evil.com')).toBe('/');
    const s = await createSessionToken(v.user);
    expect((await readSessionToken(s)).id).toBe(v.user.id);
    expect(await readSessionToken(s + 'x')).toBeNull();
  });
});

describe('profiles and applications', () => {
  let appA;
  it('saves profile revisions with conflict detection', async () => {
    const p = loadProfile('ananya');
    const s1 = await saveProfile(A, p, 0);
    expect(s1.revision).toBe(1);
    await expect(saveProfile(A, p, 0)).rejects.toMatchObject({ status: 409 });
    expect((await getProfile(A)).revision).toBe(1);
  });

  it('existing user imports a resume and tailors it to two roles', async () => {
    const pdf = (await renderResume(buildResumeDoc(loadProfile('ananya')))).pdf;
    const parsed = parseResumeText(await extractResumeText(pdf, 'resume.pdf'));
    expect(parsed.counts).toMatchObject({ education: 1, experience: 1, projects: 3 });
    const be = await createApplication(A, { description: loadJobText('node-backend-intern'), sourceType: 'text', meta: {} });
    const fe = await createApplication(A, { description: loadJobText('frontend-intern'), sourceType: 'text', meta: {} });
    appA = be.id;
    const again = await createApplication(A, { description: loadJobText('node-backend-intern'), sourceType: 'text', meta: {} });
    expect(again).toMatchObject({ id: be.id, existing: true }); // double submit doesn't duplicate
    const d1 = await generate(A, be.id);
    const d2 = await generate(A, fe.id);
    expect(d1.draft.selection.entryOrder.projects[0]).toBe('prj_saarthi');
    expect(d2.draft.selection.entryOrder.projects[0]).toBe('prj_placemate');
    expect(d2.draft.eligibility.find((e) => e.status === 'conflict').explanation).toMatch(/2027/);
    expect(d1.job.company).toBe('Paytrail Labs');
  });

  it('a conflict blocks export until the candidate decides to continue', async () => {
    const list = await listApplications(A);
    const fe = list.find((x) => x.company === 'Pixelwise Studio');
    await expect(exportVersion(A, fe.id)).rejects.toMatchObject({ status: 409 });
    const app = await getApplication(A, fe.id);
    await updateReview(A, fe.id, { draftRev: app.draftRev, eligibilityAcknowledged: true });
    const v = await exportVersion(A, fe.id);
    expect(v.versionNo).toBe(1);
  });

  it('review edits, answers, export; repeat export is idempotent; old version survives profile edits', async () => {
    let app = await getApplication(A, appA);
    const q = app.draft.questions.find((x) => x.entryId === 'prj_saarthi');
    await answerQuestion(A, appA, { draftRev: app.draftRev, questionId: q.id, answer: 'I configured an n8n webhook that forwards incoming WhatsApp messages to my Node.js script.', saveToProfile: true });
    app = await getApplication(A, appA);
    expect(app.stale).toBe(false);
    const s = app.draft.suggestions.find((x) => x.source === 'answer');
    await updateReview(A, appA, { draftRev: app.draftRev, suggestions: [{ id: s.id, state: 'accepted', editedText: 'Configured an n8n webhook that forwards incoming WhatsApp messages to a Node.js script', locked: true }] });
    await expect(updateReview(A, appA, { draftRev: app.draftRev, suggestions: [] })).rejects.toMatchObject({ status: 409 }); // stale rev
    const check = await checkPdf(A, appA);
    expect(check.check.label).toBe('PDF text check passed');
    expect(normalizeForCheck(check.text)).toContain(normalizeForCheck('Configured an n8n webhook that forwards incoming WhatsApp messages to a Node.js script'));

    const [v1, v1b] = await Promise.all([exportVersion(A, appA), exportVersion(A, appA)]);
    expect(v1b.id).toBe(v1.id);
    expect((await exportVersion(A, appA)).reused).toBe(true);
    const pdf1 = (await getVersionFile(A, v1.id, 'pdf')).body;
    const f = await getVersionFile(A, v1.id, 'pdf');
    expect(f.filename).toBe('Ananya_Rao_Paytrail_Labs_Backend_Developer_Intern.pdf');

    // Change the master profile: old version must not change; draft marked outdated.
    const prof = await getProfile(A);
    prof.data.contact.name = 'Ananya R. Rao';
    prof.data.projects[0].contributions[0].text = 'Rewritten later';
    await saveProfile(A, prof.data, prof.revision);
    expect((await getVersionFile(A, v1.id, 'pdf')).body.equals(pdf1)).toBe(true);
    expect((await getVersionFile(A, v1.id, 'txt')).body).toContain('Ananya Rao');
    app = await getApplication(A, appA);
    expect(app.stale).toBe(true);

    // Regeneration keeps the locked, edited bullet.
    const regenerated = await generate(A, appA);
    const kept = regenerated.draft.suggestions.find((x) => x.id === s.id);
    expect(kept).toMatchObject({ locked: true, state: 'accepted' });
    expect(regenerated.stale).toBe(false);
    const v2 = await exportVersion(A, appA);
    expect(v2.versionNo).toBe(2);
    expect((await getApplication(A, appA)).versions.map((v) => v.versionNo)).toEqual([2, 1]);
  });

  it('a failed AI call or compile leaves the draft intact', async () => {
    const before = await getApplication(A, appA);
    const failing = { name: 'openrouter', draft: async () => { throw new AIError('timeout', 'The AI request timed out.', { retryable: true }); } };
    await expect(generate(A, appA, { provider: failing })).rejects.toMatchObject({ code: 'timeout' });
    process.env.LATEX_SERVICE_URL = 'http://127.0.0.1:9';
    try {
      const app = await getApplication(A, appA);
      const s = app.draft.suggestions.find((x) => x.source === 'answer');
      await updateReview(A, appA, { draftRev: app.draftRev, suggestions: [{ id: s.id, state: 'accepted', editedText: 'Configured an n8n webhook for incoming WhatsApp messages', locked: true }] });
      await expect(exportVersion(A, appA)).rejects.toMatchObject({ status: 502 });
    } finally { delete process.env.LATEX_SERVICE_URL; }
    const after = await getApplication(A, appA);
    expect(after.draft.suggestions.length).toBe(before.draft.suggestions.length);
    expect(after.versions.length).toBe(before.versions.length);
  });

  it('another signed-in user cannot read, edit, delete or download it (service layer and RLS)', async () => {
    const app = await getApplication(A, appA);
    const vid = app.versions[0].id;
    await expect(getApplication(B, appA)).rejects.toMatchObject({ status: 404 });
    await expect(getVersionFile(B, vid, 'pdf')).rejects.toMatchObject({ status: 404 });
    await expect(updateReview(B, appA, { draftRev: app.draftRev, eligibilityAcknowledged: true })).rejects.toMatchObject({ status: 404 });
    await expect(exportVersion(B, appA)).rejects.toMatchObject({ status: 404 });
    await expect(deleteApplication(B, appA)).rejects.toMatchObject({ status: 404 });
    expect(await listApplications(B)).toEqual([]);
    expect((await getProfile(B)).exists).toBe(false);
    // Raw SQL as user B, bypassing service-level filters: RLS must hide A's rows.
    const raw = await withUser(B, async (c) => ({
      v: (await c.query('select id from resume_versions')).rowCount,
      a: (await c.query('select id from applications')).rowCount,
      p: (await c.query('select user_id from profiles')).rowCount,
      upd: (await c.query("update applications set status = 'draft' where id = $1", [appA])).rowCount,
      del: (await c.query('delete from resume_versions where id = $1', [vid])).rowCount,
    }));
    expect(raw).toEqual({ v: 0, a: 0, p: 0, upd: 0, del: 0 });
    await expect(withUser(B, (c) => c.query('insert into applications(user_id, job_id) values ($1, (select job_id from applications limit 1))', [A]))).rejects.toThrow(/row-level security|null value/);
    await expect(withUser(A, (c) => c.query("update resume_versions set filename = 'x' where id = $1", [vid]))).rejects.toThrow(/immutable|permission denied/);
  });

  it('a candidate with no employment completes the flow', async () => {
    await saveProfile(B, loadProfile('rohan'), 0);
    const a = await createApplication(B, { description: loadJobText('frontend-intern'), sourceType: 'text', meta: {} });
    const g = await generate(B, a.id);
    expect(g.draft.eligibility.some((e) => e.status === 'conflict')).toBe(false);
    const v = await exportVersion(B, a.id);
    const txt = (await getVersionFile(B, v.id, 'txt')).body;
    expect(txt).not.toMatch(/Experience/);
    expect(txt).toContain('QuickNotes');
  });

  it('deleting all data removes profile, applications and versions', async () => {
    await deleteAllData(B);
    expect(await listApplications(B)).toEqual([]);
    expect((await getProfile(B)).exists).toBe(false);
  });
});
