import crypto from 'node:crypto';
import { z } from 'zod';
import { withUser, isUuid } from '../db/index.js';
import { ProfileSchema, newId, emptyProfile } from '../resume/schema.js';
import { buildResumeDoc } from '../resume/build.js';
import { generateDraft, draftToSelection, effectiveProfile, applyAnswer, refreshMatches, cleanAnswer } from '../analysis/draft.js';
import { renderResume } from '../latex/pipeline.js';
import { renderTex } from '../latex/template.js';
import { TEMPLATE_VERSION } from '../latex/template.js';
import { getProvider } from '../ai/provider.js';
import { analyzeJobText, contentHash } from './jobs.js';
import { addEvidenceToProfile } from './profile.js';
import { HttpError } from './errors.js';
import { once } from './inflight.js';
import { log } from './log.js';

const notFound = () => new HttpError(404, 'Application not found.');

async function load(c, uid, id, { lock = false } = {}) {
  if (!isUuid(id)) throw notFound();
  const r = await c.query(`select a.*, j.source_type, j.source_url, j.final_url, j.company, j.title, j.location, j.employment_type, j.description, j.analysis, j.analysis_provider, j.content_hash, j.created_at as job_created_at
    from applications a join jobs j on j.id = a.job_id where a.id = $1 and a.user_id = $2 ${lock ? 'for update of a' : ''}`, [id, uid]);
  if (!r.rowCount) throw notFound();
  const row = r.rows[0];
  const p = await c.query('select data, revision from profiles where user_id = $1', [uid]);
  return {
    row,
    job: { ...row.analysis, company: row.company, title: row.title, location: row.location, employmentType: row.employment_type },
    profile: p.rowCount ? ProfileSchema.parse(p.rows[0].data) : null,
    profileRevision: p.rowCount ? p.rows[0].revision : 0,
  };
}

export const previewDoc = (profile, draft) => buildResumeDoc(effectiveProfile(profile, draft?.extraEvidence), draft ? draftToSelection(draft) : {});

const CreateInput = z.object({
  description: z.string().min(80).max(30000),
  sourceType: z.enum(['url', 'text']),
  sourceUrl: z.string().max(2000).nullable().optional(),
  finalUrl: z.string().max(2000).nullable().optional(),
  meta: z.object({ company: z.string().max(160).optional(), title: z.string().max(200).optional(), location: z.string().max(160).optional(), employmentType: z.string().max(80).optional() }).default({}),
});

/** Save a previewed job snapshot and open an application for it (idempotent per user + content). */
export async function createApplication(uid, input) {
  const parsed = CreateInput.safeParse(input);
  if (!parsed.success) throw new HttpError(400, 'The job description is missing or too short.');
  const { description, sourceType, sourceUrl, finalUrl, meta } = parsed.data;
  // Re-derive the analysis server-side (cached) instead of trusting client-sent requirements.
  const analysis = await analyzeJobText(description, meta);
  const hash = contentHash(description);
  return withUser(uid, async (c) => {
    const existing = await c.query('select a.id from applications a join jobs j on j.id = a.job_id where a.user_id = $1 and j.content_hash = $2 and coalesce(j.source_url, \'\') = coalesce($3, \'\') order by a.created_at desc limit 1', [uid, hash, sourceUrl || null]);
    if (existing.rowCount) return { id: existing.rows[0].id, existing: true };
    const j = await c.query(`insert into jobs(user_id, source_type, source_url, final_url, company, title, location, employment_type, description, content_hash, analysis, analysis_provider)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, [uid, sourceType, sourceUrl || null, finalUrl || null, analysis.company, analysis.title, analysis.location, analysis.employmentType, description, hash, analysis, analysis.provider]);
    const a = await c.query('insert into applications(user_id, job_id) values ($1, $2) returning id', [uid, j.rows[0].id]);
    return { id: a.rows[0].id, existing: false };
  });
}

export async function listApplications(uid) {
  return withUser(uid, async (c) => {
    const r = await c.query(`select a.id, a.status, a.created_at, a.updated_at, j.company, j.title, j.source_url,
        (select json_build_object('id', v.id, 'versionNo', v.version_no, 'createdAt', v.created_at, 'filename', v.filename) from resume_versions v where v.application_id = a.id order by v.version_no desc limit 1) as latest
      from applications a join jobs j on j.id = a.job_id where a.user_id = $1 order by a.updated_at desc`, [uid]);
    return r.rows;
  });
}

function summarize(ctx) {
  const { row, job, profile, profileRevision } = ctx;
  const draft = row.draft;
  return {
    id: row.id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    draftRev: row.draft_rev,
    job: { company: job.company, title: job.title, location: job.location, employmentType: job.employmentType, requirements: job.requirements, provider: row.analysis_provider, sourceType: row.source_type, sourceUrl: row.source_url, finalUrl: row.final_url, description: row.description, savedAt: row.job_created_at },
    draft,
    hasProfile: !!profile,
    profileRevision,
    stale: !!draft && row.profile_revision !== profileRevision,
    preview: profile ? previewDoc(profile, draft) : null,
    entries: profile ? {
      experience: profile.experience.map((e) => ({ id: e.id, title: `${e.title} – ${e.organization}`, bullets: e.bullets })),
      projects: effectiveProfile(profile, draft?.extraEvidence).projects.map((p) => ({ id: p.id, title: p.title, bullets: p.contributions })),
    } : null,
  };
}

export async function getApplication(uid, id) {
  return withUser(uid, async (c) => {
    const ctx = await load(c, uid, id);
    const v = await c.query('select id, version_no, filename, created_at, check_result, profile_revision from resume_versions where application_id = $1 and user_id = $2 order by version_no desc', [id, uid]);
    return { ...summarize(ctx), versions: v.rows.map((x) => ({ id: x.id, versionNo: x.version_no, filename: x.filename, createdAt: x.created_at, check: x.check_result })) };
  });
}

export async function deleteApplication(uid, id) {
  return withUser(uid, async (c) => {
    if (!isUuid(id)) throw notFound();
    const r = await c.query('delete from applications where id = $1 and user_id = $2 returning job_id', [id, uid]);
    if (!r.rowCount) throw notFound();
    await c.query('delete from jobs where id = $1 and user_id = $2 and not exists (select 1 from applications where job_id = $1)', [r.rows[0].job_id, uid]);
    return { ok: true };
  });
}

/** Generate or regenerate the draft. Failures leave the stored draft untouched. */
export async function generate(uid, id, { provider = getProvider() } = {}) {
  return once(`generate:${uid}:${id}`, async () => {
    const ctx = await withUser(uid, (c) => load(c, uid, id));
    if (!ctx.profile) throw new HttpError(400, 'Create your profile first, then tailor.');
    const t0 = Date.now();
    const draft = await generateDraft({ profile: ctx.profile, job: ctx.job, previous: ctx.row.draft, provider, profileRevision: ctx.profileRevision, jobHash: ctx.row.content_hash });
    log('draft_generated', { provider: provider.name, ms: Date.now() - t0, suggestions: draft.suggestions.length, questions: draft.questions.length });
    await withUser(uid, (c) => c.query('update applications set draft = $3, profile_revision = $4, draft_rev = draft_rev + 1, updated_at = now() where id = $1 and user_id = $2', [id, uid, draft, ctx.profileRevision]));
    return getApplication(uid, id);
  });
}

const ReviewInput = z.object({
  draftRev: z.number().int(),
  suggestions: z.array(z.object({ id: z.string(), state: z.enum(['pending', 'accepted', 'rejected']), editedText: z.string().trim().min(1).max(400).nullable(), locked: z.boolean() })).optional(),
  questions: z.array(z.object({ id: z.string(), status: z.enum(['open', 'skipped']) })).optional(),
  selection: z.object({
    sectionOrder: z.array(z.string()).max(10),
    entryOrder: z.record(z.string(), z.array(z.string()).max(50)),
    excluded: z.array(z.string()).max(200),
    bulletOrder: z.record(z.string(), z.array(z.string()).max(30)).optional(),
    hiddenBullets: z.array(z.string()).max(300).optional(),
  }).optional(),
  eligibilityAcknowledged: z.boolean().optional(),
});

/** Apply review decisions. Only state fields can change — proposed text and evidence are server-owned. */
export async function updateReview(uid, id, body) {
  const parsed = ReviewInput.safeParse(body);
  if (!parsed.success) throw new HttpError(400, 'Invalid review update.');
  const input = parsed.data;
  return withUser(uid, async (c) => {
    const ctx = await load(c, uid, id, { lock: true });
    const draft = ctx.row.draft;
    if (!draft) throw new HttpError(400, 'Generate a draft first.');
    if (input.draftRev !== ctx.row.draft_rev) throw new HttpError(409, 'This draft changed in another tab or request. Reload to continue.', { draftRev: ctx.row.draft_rev });
    for (const u of input.suggestions || []) {
      const s = draft.suggestions.find((x) => x.id === u.id);
      if (!s) continue;
      s.state = u.state; s.editedText = u.editedText; s.locked = u.locked;
    }
    for (const u of input.questions || []) {
      const q = draft.questions.find((x) => x.id === u.id);
      if (q && q.status !== 'answered') q.status = u.status;
    }
    if (input.selection) {
      draft.selection = { ...draft.selection, ...input.selection };
      draft.selectionTouched = true;
    }
    if (input.eligibilityAcknowledged !== undefined) draft.eligibilityAcknowledged = input.eligibilityAcknowledged;
    await c.query('update applications set draft = $3, draft_rev = draft_rev + 1, updated_at = now() where id = $1 and user_id = $2', [id, uid, draft]);
    return { draftRev: ctx.row.draft_rev + 1, draft, preview: previewDoc(ctx.profile, draft) };
  });
}

const AnswerInput = z.object({ draftRev: z.number().int(), questionId: z.string(), answer: z.string().trim().min(3).max(600), saveToProfile: z.boolean(), entryId: z.string().nullable().optional() });

export async function answerQuestion(uid, id, body) {
  const parsed = AnswerInput.safeParse(body);
  if (!parsed.success) throw new HttpError(400, 'Write a short answer (at least a few words).');
  const { draftRev, questionId, answer, saveToProfile, entryId } = parsed.data;
  return withUser(uid, async (c) => {
    const ctx = await load(c, uid, id, { lock: true });
    const draft = ctx.row.draft;
    if (!draft) throw new HttpError(400, 'Generate a draft first.');
    if (draftRev !== ctx.row.draft_rev) throw new HttpError(409, 'This draft changed. Reload to continue.');
    const q = draft.questions.find((x) => x.id === questionId);
    if (!q || q.status === 'answered') throw new HttpError(400, 'That question is no longer open.');
    const target = entryId || q.entryId;
    const isEntry = ctx.profile && [...ctx.profile.projects, ...ctx.profile.experience].some((e) => e.id === target);
    if (!isEntry) throw new HttpError(400, 'Choose the project or experience this answer belongs to.');
    q.entryId = target;
    const evidence = { id: newId('ans'), text: cleanAnswer(answer) };
    let profile = ctx.profile;
    let profileRevision = ctx.row.profile_revision;
    if (saveToProfile) {
      const saved = await addEvidenceToProfile(uid, target, evidence, c);
      profile = saved.data;
      // Only advance the draft's revision if it was current; otherwise it stays marked as outdated.
      if (ctx.row.profile_revision === ctx.profileRevision) profileRevision = saved.revision;
    } else {
      draft.extraEvidence = [...(draft.extraEvidence || []), { id: evidence.id, entryId: target, text: evidence.text }];
    }
    q.saveToProfile = saveToProfile;
    applyAnswer(draft, questionId, answer, { evidenceId: evidence.id });
    refreshMatches(draft, profile, ctx.job);
    await c.query('update applications set draft = $3, profile_revision = $4, draft_rev = draft_rev + 1, updated_at = now() where id = $1 and user_id = $2', [id, uid, draft, profileRevision]);
    return { draftRev: ctx.row.draft_rev + 1 };
  });
}

function currentDoc(ctx) {
  if (!ctx.profile) throw new HttpError(400, 'Create your profile first.');
  return previewDoc(ctx.profile, ctx.row.draft);
}

/** Compile and run the PDF text check without saving a version. */
export async function checkPdf(uid, id) {
  return once(`check:${uid}:${id}`, async () => {
    const ctx = await withUser(uid, (c) => load(c, uid, id));
    const doc = currentDoc(ctx);
    const r = await renderResume(doc).catch((e) => { throw new HttpError(502, e.message || 'Could not compile the resume.', { retryable: true }); });
    return { text: r.text, check: r.check };
  });
}

const slug = (s) => String(s || '').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
export function exportFilename(name, company, title) {
  const parts = [...String(name || 'Resume').trim().split(/\s+/).slice(0, 3), company, title].map(slug).filter(Boolean);
  return `${parts.join('_') || 'Resume'}.pdf`;
}

/** Create an immutable version. Same content → same version (idempotent). */
export async function exportVersion(uid, id) {
  return once(`export:${uid}:${id}`, async () => {
    const ctx = await withUser(uid, (c) => load(c, uid, id));
    const draft = ctx.row.draft;
    if (draft?.eligibility?.some((e) => e.status === 'conflict') && !draft.eligibilityAcknowledged) throw new HttpError(409, 'Review the eligibility conflict first.');
    const doc = currentDoc(ctx);
    const hash = crypto.createHash('sha256').update(TEMPLATE_VERSION + JSON.stringify(doc)).digest('hex');
    const existing = await withUser(uid, (c) => c.query('select id, version_no from resume_versions where application_id = $1 and content_hash = $2', [id, hash]));
    if (existing.rowCount) return { id: existing.rows[0].id, versionNo: existing.rows[0].version_no, reused: true };
    let rendered;
    try { rendered = await renderResume(doc); } catch (e) { throw new HttpError(502, `${e.message || 'Compilation failed'}. Your draft is unchanged — try again.`, { retryable: true }); }
    const filename = exportFilename(doc.contact.name, ctx.job.company, ctx.job.title);
    return withUser(uid, async (c) => {
      await c.query('select id from applications where id = $1 and user_id = $2 for update', [id, uid]);
      const again = await c.query('select id, version_no from resume_versions where application_id = $1 and content_hash = $2', [id, hash]);
      if (again.rowCount) return { id: again.rows[0].id, versionNo: again.rows[0].version_no, reused: true };
      const n = await c.query('select coalesce(max(version_no), 0) + 1 as n from resume_versions where application_id = $1', [id]);
      const v = await c.query(`insert into resume_versions(application_id, user_id, version_no, content_hash, resume_doc, tex, pdf, pdf_text, check_result, filename, profile_revision, template_version)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id, version_no`, [id, uid, n.rows[0].n, hash, doc, rendered.tex, rendered.pdf, rendered.text, rendered.check, filename, ctx.profileRevision, TEMPLATE_VERSION]);
      await c.query("update applications set status = 'exported', updated_at = now() where id = $1 and user_id = $2", [id, uid]);
      return { id: v.rows[0].id, versionNo: v.rows[0].version_no, reused: false, check: rendered.check };
    });
  });
}

export async function getApplicationTex(uid, id) {
  const ctx = await withUser(uid, (c) => load(c, uid, id));
  const draft = ctx.row.draft;
  if (draft?.eligibility?.some((e) => e.status === 'conflict') && !draft.eligibilityAcknowledged) {
    throw new HttpError(409, 'Review the eligibility conflict first.');
  }
  const doc = currentDoc(ctx);
  const tex = renderTex(doc);
  const filename = exportFilename(doc.contact.name, ctx.job.company, ctx.job.title).replace(/\.pdf$/, '.tex');
  return { body: tex, filename, contentType: 'application/x-tex; charset=utf-8' };
}

export async function getVersionFile(uid, versionId, kind) {
  if (!isUuid(versionId)) throw new HttpError(404, 'Version not found.');
  return withUser(uid, async (c) => {
    const col = { pdf: 'pdf', tex: 'tex', txt: 'pdf_text' }[kind];
    if (!col) throw new HttpError(400, 'Unknown format.');
    const r = await c.query(`select ${col} as body, filename from resume_versions where id = $1 and user_id = $2`, [versionId, uid]);
    if (!r.rowCount) throw new HttpError(404, 'Version not found.');
    const base = r.rows[0].filename.replace(/\.pdf$/, '');
    return { body: r.rows[0].body, filename: kind === 'pdf' ? r.rows[0].filename : `${base}.${kind}`, contentType: { pdf: 'application/pdf', tex: 'application/x-tex; charset=utf-8', txt: 'text/plain; charset=utf-8' }[kind] };
  });
}

export { emptyProfile };
