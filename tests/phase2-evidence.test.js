import { describe, it, expect } from 'vitest';
import { extractRequirementsByRules } from '../lib/analysis/extract-rules.js';
import { matchAll, computeSelection } from '../lib/analysis/evidence.js';
import { evaluateEligibility } from '../lib/analysis/eligibility.js';
import { guardSuggestion } from '../lib/analysis/guard.js';
import { generateDraft, demoProvider, mergeSuggestions, draftToSelection, applyAnswer, refreshMatches, effectiveProfile } from '../lib/analysis/draft.js';
import { buildResumeDoc } from '../lib/resume/build.js';
import { indexEvidence } from '../lib/resume/schema.js';
import { renderTex } from '../lib/latex/template.js';
import { loadProfile, loadJobText } from './helpers.js';

const nodeJob = extractRequirementsByRules(loadJobText('node-backend-intern'));
const feJob = extractRequirementsByRules(loadJobText('frontend-intern'));
const reqByText = (job, s) => job.requirements.find((r) => r.quote.includes(s));

describe('requirement extraction (rules)', () => {
  it('keeps categories separate and preserves employer wording', () => {
    const text = loadJobText('node-backend-intern');
    for (const r of nodeJob.requirements) expect(text).toContain(r.quote);
    expect(reqByText(nodeJob, 'PostgreSQL').category).toBe('required');
    expect(reqByText(nodeJob, 'Docker').category).toBe('preferred'); // preference not promoted
    expect(reqByText(nodeJob, 'graduating in 2026 or 2027')).toMatchObject({ category: 'eligibility', eligibilityType: 'graduation_year', years: [2026, 2027] });
    expect(reqByText(nodeJob, 'Bengaluru office').eligibilityType).toBe('availability');
    expect(new Set(nodeJob.requirements.map((r) => r.id)).size).toBe(nodeJob.requirements.length);
  });
});

describe('evidence matching', () => {
  const p = loadProfile('ananya');
  it('PostgreSQL stays unsupported when the profile only mentions MongoDB', () => {
    const m = matchAll(nodeJob.requirements, p).find((x) => x.requirementId === reqByText(nodeJob, 'PostgreSQL').id);
    expect(m.status).toBe('no_evidence');
    expect(m.evidenceIds).toEqual([]);
  });
  it('a skill listed without usage needs confirmation, not support', () => {
    const m = matchAll(feJob.requirements, p).find((x) => x.requirementId === reqByText(feJob, 'TypeScript').id);
    expect(m.status).toBe('needs_confirmation');
  });
  it('two sample roles prioritise different projects from the same profile', () => {
    const s1 = computeSelection(p, nodeJob.requirements, matchAll(nodeJob.requirements, p));
    const s2 = computeSelection(p, feJob.requirements, matchAll(feJob.requirements, p));
    expect(s1.entryOrder.projects[0]).toBe('prj_saarthi');
    expect(s2.entryOrder.projects[0]).toBe('prj_placemate');
  });
});

describe('eligibility', () => {
  const req = reqByText(feJob, '2027 batch');
  it('explicit batch mismatch is a conflict', () => {
    expect(evaluateEligibility(req, loadProfile('ananya')).status).toBe('conflict');
    expect(evaluateEligibility(req, loadProfile('rohan')).status).toBe('meets');
  });
  it('missing graduation year is unknown, not a conflict', () => {
    const p = loadProfile('ananya');
    p.education[0].endYear = '';
    expect(evaluateEligibility(req, p).status).toBe('unknown');
  });
  it('"be able to" is not read as a B.E. degree', () => {
    expect(reqByText(nodeJob, 'able to work').eligibilityType).not.toBe('degree');
  });
});

describe('factual guard', () => {
  const ev = ['Built a WhatsApp AI tutor using Node.js and n8n'];
  it('accepts a faithful rewrite', () => {
    expect(guardSuggestion('Built a WhatsApp AI tutor with Node.js and n8n for Class 10 students', [...ev, 'Class 10 science']).ok).toBe(true);
  });
  it('rejects a technology the evidence does not mention', () => {
    expect(guardSuggestion('Built REST APIs in Node.js backed by PostgreSQL', ev).ok).toBe(false);
  });
  it('rejects an invented metric', () => {
    expect(guardSuggestion('Built a WhatsApp AI tutor using Node.js and n8n used by 500+ students', ev).ok).toBe(false);
  });
  it('rejects ownership escalation and dropped "helped"', () => {
    expect(guardSuggestion('Led the move of cron jobs to BullMQ', ["Helped move nightly cron jobs to a BullMQ queue under a senior engineer's guidance"]).ok).toBe(false);
    expect(guardSuggestion('Moved nightly cron jobs to a BullMQ queue', ["Helped move nightly cron jobs to a BullMQ queue under a senior engineer's guidance"]).ok).toBe(false);
  });
  it('rejects the employer name presented as experience', () => {
    expect(guardSuggestion('Built Paytrail Labs merchant APIs using Node.js', ev, { companyName: 'Paytrail Labs' }).ok).toBe(false);
  });
});

describe('drafting', () => {
  it('every suggestion cites valid candidate entries; unsupported tech never becomes a candidate skill', async () => {
    const p = loadProfile('ananya');
    const d = await generateDraft({ profile: p, job: nodeJob, provider: demoProvider });
    const idx = indexEvidence(p);
    for (const s of d.suggestions) for (const id of s.evidenceIds) expect(idx.has(id)).toBe(true);
    d.suggestions.forEach((s) => (s.state = 'accepted'));
    const tex = renderTex(buildResumeDoc(p, draftToSelection(d)));
    expect(tex).not.toMatch(/PostgreSQL|Docker|RabbitMQ|Mocha/);
    expect(d.questions.length).toBeLessThanOrEqual(3);
  });

  it('an answered question becomes evidence and a reviewable bullet, never an invented one', async () => {
    const p = loadProfile('ananya');
    const d = await generateDraft({ profile: p, job: nodeJob, provider: demoProvider });
    const q = d.questions.find((x) => x.entryId === 'prj_saarthi');
    expect(q.question).toMatch(/n8n/);
    d.extraEvidence.push({ id: 'ans_1', entryId: 'prj_saarthi', text: 'Configured an n8n webhook that forwards incoming WhatsApp messages to my Node.js script' });
    applyAnswer(d, q.id, 'I configured an n8n webhook that forwards incoming WhatsApp messages to my Node.js script.', { evidenceId: 'ans_1' });
    const s = d.suggestions.at(-1);
    expect(s).toMatchObject({ type: 'new_bullet', evidenceIds: ['ans_1'], state: 'pending' });
    expect(s.proposedText).toBe('Configured an n8n webhook that forwards incoming WhatsApp messages to my Node.js script');
    expect(s.proposedText).not.toMatch(/endpoint|REST/);
    refreshMatches(d, p, nodeJob);
    s.state = 'accepted';
    const doc = buildResumeDoc(effectiveProfile(p, d.extraEvidence), draftToSelection(d));
    const saarthi = doc.sections.find((x) => x.key === 'projects').items.find((i) => i.id === 'prj_saarthi');
    expect(saarthi.bullets.map((b) => b.text)).toContain(s.proposedText);
  });

  it('locked and edited bullets survive regeneration; rejected text is not re-proposed', () => {
    const p = loadProfile('ananya');
    const base = { type: 'rewrite', targetEntryId: 'exp_kirana', originalText: 'x', evidenceIds: ['exp_kirana_b1'], requirementIds: [], reason: 'r', editedText: null, source: 'ai' };
    const prev = [
      { ...base, id: 'a', targetBulletId: 'exp_kirana_b1', proposedText: 'Locked text', state: 'accepted', locked: true },
      { ...base, id: 'b', targetBulletId: 'exp_kirana_b2', proposedText: 'Rejected text', state: 'rejected', locked: false },
      { ...base, id: 'c', targetBulletId: 'exp_kirana_b3', proposedText: 'Old', state: 'pending', locked: false, editedText: 'My edit' },
    ];
    const next = [
      { ...base, id: 'n1', targetBulletId: 'exp_kirana_b1', proposedText: 'New for b1', state: 'pending', locked: false },
      { ...base, id: 'n2', targetBulletId: 'exp_kirana_b2', proposedText: 'Rejected text', state: 'pending', locked: false },
      { ...base, id: 'n3', targetBulletId: 'exp_kirana_b3', proposedText: 'New for b3', state: 'pending', locked: false },
    ];
    const merged = mergeSuggestions(prev, next, p);
    expect(merged.find((s) => s.targetBulletId === 'exp_kirana_b1').proposedText).toBe('Locked text');
    expect(merged.filter((s) => s.targetBulletId === 'exp_kirana_b1')).toHaveLength(1);
    expect(merged.find((s) => s.proposedText === 'Rejected text')).toBeUndefined();
    expect(merged.find((s) => s.targetBulletId === 'exp_kirana_b3').editedText).toBe('My edit');
  });

  it('works for a candidate with no employment history', async () => {
    const p = loadProfile('rohan');
    const d = await generateDraft({ profile: p, job: feJob, provider: demoProvider });
    expect(d.eligibility.find((e) => e.status === 'conflict')).toBeUndefined();
    const doc = buildResumeDoc(p, draftToSelection(d));
    expect(doc.sections.map((s) => s.key)).not.toContain('experience');
  });
});
