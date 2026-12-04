// Draft assembly: combines provider output with deterministic checks, merges with
// the user's previous review decisions, and produces the resume selection.
import { newId } from '../resume/schema.js';
import { indexEvidence } from '../resume/schema.js';
import { matchAll, computeSelection } from './evidence.js';
import { evaluateEligibility } from './eligibility.js';
import { guardSuggestion } from './guard.js';
import { detectTerms, findAlias } from './lexicon.js';

export const ANALYSIS_VERSION = 'analysis-v1';
export const DRAFT_VERSION = 'draft-v1';
export const MAX_QUESTIONS = 3;
const RANK = { supported: 2, needs_confirmation: 1, no_evidence: 0 };

/** Master profile + application-only confirmed answers (not saved to the master profile). */
export function effectiveProfile(profile, extraEvidence = []) {
  if (!extraEvidence?.length) return profile;
  const p = structuredClone(profile);
  for (const x of extraEvidence) {
    const pr = p.projects.find((e) => e.id === x.entryId);
    const ex = p.experience.find((e) => e.id === x.entryId);
    if (pr) pr.contributions.push({ id: x.id, text: x.text });
    else if (ex) ex.bullets.push({ id: x.id, text: x.text });
  }
  return p;
}

/** Evidence records sent to a model: no contact details, only what's needed. */
export function evidencePayload(profile) {
  const out = [];
  for (const [id, ev] of indexEvidence(profile)) {
    if (ev.kind === 'education') continue; // eligibility is checked deterministically
    out.push({ id, kind: ev.kind, text: ev.text, ...(ev.parent ? { parentId: ev.parent.id } : {}) });
  }
  return out;
}

export function reconcileMatches(ruleMatches, aiMatches, validIds) {
  const byReq = new Map((aiMatches || []).map((m) => [m.requirementId, m]));
  return ruleMatches.map((rule) => {
    const ai = byReq.get(rule.requirementId);
    if (!ai) return rule;
    const ids = ai.evidenceIds.filter((id) => validIds.has(id));
    // Never more optimistic than the deterministic evidence check.
    let status = RANK[ai.status] <= RANK[rule.status] ? ai.status : rule.status;
    if (status !== 'no_evidence' && !ids.length && !rule.evidenceIds.length) status = 'no_evidence';
    const capped = status !== ai.status;
    return {
      ...rule,
      status,
      evidenceIds: status === 'no_evidence' ? [] : [...new Set([...rule.evidenceIds, ...ids])].slice(0, 4),
      explanation: capped ? rule.explanation : ai.explanation || rule.explanation,
    };
  });
}

function evidenceText(idx, ids) {
  return ids.map((id) => {
    const ev = idx.get(id);
    if (!ev) return '';
    if (ev.parent?.tech) return `${ev.text} (project tech: ${ev.parent.tech.join(', ')})`;
    return ev.text;
  });
}

export function guardSuggestions(suggestions, profile, job) {
  const idx = indexEvidence(profile);
  const kept = [];
  const removed = [];
  for (const s of suggestions) {
    const okIds = s.evidenceIds.length && s.evidenceIds.every((id) => idx.has(id));
    const g = okIds ? guardSuggestion(s.proposedText, evidenceText(idx, s.evidenceIds), { companyName: job.company }) : { ok: false, violations: ['cites evidence that is not in your profile'] };
    if (g.ok) kept.push(s);
    else removed.push({ text: s.proposedText, violations: g.violations });
  }
  return { kept, removed };
}

/** Rule-based clarification questions for high-value gaps where related work exists. */
export function ruleQuestions(requirements, matches, profile, alreadyAsked = []) {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const idx = indexEvidence(profile);
  const askedReqs = new Set(alreadyAsked.flatMap((q) => q.requirementIds));
  const order = { required: 0, responsibility: 1, preferred: 2, unclear: 3 };
  const TOOLISH = new Set(['n8n', 'Webhooks', 'Firebase', 'Supabase']);
  const cands = matches
    .filter((m) => m.status === 'needs_confirmation' && !askedReqs.has(m.requirementId) && (m.detail?.relOnly?.length || m.detail?.claimOnly?.length))
    .filter((m) => ['required', 'responsibility'].includes(reqById.get(m.requirementId).category))
    .sort((a, b) => order[reqById.get(a.requirementId).category] - order[reqById.get(b.requirementId).category] || (b.detail.relOnly.length - a.detail.relOnly.length));
  const out = [];
  const usedTerms = new Set();
  for (const m of cands) {
    const req = reqById.get(m.requirementId);
    const term = m.detail.relOnly[0] || m.detail.claimOnly[0];
    if (usedTerms.has(term)) continue;
    usedTerms.add(term);
    const evs = m.evidenceIds.map((id) => idx.get(id)).filter((ev) => ev && ['project', 'experience', 'project_contribution', 'experience_bullet'].includes(ev.kind));
    const termsOf = (ev) => detectTerms([ev.text, ev.entry.tech?.join(' '), ev.parent?.tech?.join(' ')].join(' '));
    // Ask where the gap is most ambiguous: work done through a tool (e.g. an n8n webhook).
    const entryEv = evs.find((ev) => termsOf(ev).some((t) => TOOLISH.has(t))) || evs[0];
    const entry = entryEv ? (entryEv.parent || entryEv.entry) : null;
    const name = entry ? (entry.organization ? `your ${entry.organization} internship` : `“${entry.title}”`) : null;
    const tools = entryEv ? termsOf(entryEv).filter((t) => TOOLISH.has(t)) : [];
    let question;
    if (m.detail.relOnly.includes(term) && name) {
      question = `The job asks for ${term}. In ${name}, what did you personally build that relates to it?${tools.length ? ` For example, did you write that code yourself, or configure ${tools.join(' / ')}?` : ' Describe your own part, not the project as a whole.'}`;
    } else {
      question = `Your skills list includes ${term}, but none of your entries show how you used it. Where did you use ${term}, and what did you do with it?`;
    }
    out.push({ id: newId('q'), question, requirementIds: [req.id], entryId: entry?.id || null, status: 'open', answer: '', saveToProfile: true });
  }
  return out;
}

/** Demo-mode suggestions: align technology names with the employer's wording. Rule-based. */
export function ruleSuggestions(requirements, matches, profile) {
  const idx = indexEvidence(profile);
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const out = new Map();
  for (const m of matches) {
    if (m.status !== 'supported') continue;
    const req = reqById.get(m.requirementId);
    for (const id of m.evidenceIds) {
      const ev = idx.get(id);
      if (!ev || !['project_contribution', 'experience_bullet'].includes(ev.kind)) continue;
      let text = out.get(id)?.proposedText ?? ev.text;
      for (const t of m.terms) {
        const theirs = findAlias(req.quote, t);
        const mine = findAlias(text, t);
        if (theirs && mine && theirs !== mine && theirs.toLowerCase() !== mine.toLowerCase() && !/^(js|ts)$/i.test(theirs)) text = text.replace(mine, theirs);
      }
      if (text !== ev.text) {
        const prev = out.get(id);
        out.set(id, {
          id: newId('sg'), type: 'rewrite', targetEntryId: ev.parent.id, targetBulletId: id, originalText: ev.text, proposedText: text,
          evidenceIds: [id], requirementIds: [...new Set([...(prev?.requirementIds || []), req.id])],
          reason: 'Uses the same name for this technology as the job posting.', state: 'pending', editedText: null, locked: false, source: 'demo',
        });
      }
    }
  }
  return [...out.values()];
}

function bulletExists(profile, id) { return indexEvidence(profile).has(id); }

/** Keeps locked/accepted/edited decisions; doesn't re-propose rejected text. */
export function mergeSuggestions(prev = [], next = [], profile) {
  const keep = prev.filter((s) => (s.locked || s.state === 'accepted' || s.editedText != null || (s.source === 'answer' && s.state !== 'rejected')) && (s.targetBulletId ? bulletExists(profile, s.targetBulletId) : bulletExists(profile, s.targetEntryId)));
  const taken = new Set(keep.filter((s) => s.targetBulletId).map((s) => s.targetBulletId));
  const rejected = new Set(prev.filter((s) => s.state === 'rejected').map((s) => `${s.targetBulletId}|${s.proposedText}`));
  const fresh = next.filter((s) => !(s.targetBulletId && taken.has(s.targetBulletId)) && !rejected.has(`${s.targetBulletId}|${s.proposedText}`));
  return [...keep, ...fresh];
}

/**
 * Generate (or regenerate) a draft.
 * @param provider { name, model?, draft({requirements, evidence, ruleMatches, job}) → { matches, suggestions, questions } }
 */
export async function generateDraft({ profile, job, previous = null, provider, profileRevision = null, jobHash = null }) {
  const extraEvidence = previous?.extraEvidence || [];
  const eff = effectiveProfile(profile, extraEvidence);
  const reqs = job.requirements;
  const ruleMatches = matchAll(reqs, eff);
  const eligibility = reqs.filter((r) => r.category === 'eligibility').map((r) => evaluateEligibility(r, eff));
  const evidence = evidencePayload(eff);
  const validIds = new Set(evidence.map((e) => e.id));
  const askedBefore = (previous?.questions || []);
  const remainingQ = Math.max(0, MAX_QUESTIONS - askedBefore.length);

  const out = await provider.draft({ requirements: reqs.filter((r) => r.category !== 'eligibility'), evidence, ruleMatches, job, profile: eff, maxQuestions: remainingQ, askedBefore });
  const matches = reconcileMatches(ruleMatches, out.matches, validIds);
  const { kept, removed } = guardSuggestions(out.suggestions || [], eff, job);
  const suggestions = mergeSuggestions(previous?.suggestions, kept, eff);
  const askedReqs = new Set(askedBefore.flatMap((q) => q.requirementIds));
  const newQs = (out.questions || []).filter((q) => !q.requirementIds.some((r) => askedReqs.has(r))).slice(0, remainingQ);
  const notices = [];
  if (removed.length) notices.push(`${removed.length} suggestion${removed.length > 1 ? 's were' : ' was'} removed because ${removed.length > 1 ? 'they' : 'it'} included details not found in your profile.`);

  const selection = previous?.selection && previous.selectionTouched ? previous.selection : computeSelection(eff, reqs, matches);
  return {
    version: DRAFT_VERSION,
    generatedAt: new Date().toISOString(),
    provider: provider.name,
    model: provider.model || null,
    profileRevision,
    jobHash,
    eligibility,
    eligibilityAcknowledged: previous?.eligibilityAcknowledged || false,
    matches,
    suggestions,
    removedSuggestions: removed,
    questions: [...askedBefore, ...newQs],
    extraEvidence,
    selection,
    selectionTouched: previous?.selectionTouched || false,
    notices,
  };
}

export function cleanAnswer(text) {
  let t = String(text).replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  t = t.replace(/^(i|we)\s+(have\s+|had\s+)?/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Turn an answered question into evidence + a pending new-bullet suggestion. */
export function applyAnswer(draft, questionId, answer, { evidenceId }) {
  const q = draft.questions.find((x) => x.id === questionId);
  if (!q) throw new Error('Question not found');
  const text = cleanAnswer(answer);
  q.status = 'answered';
  q.answer = String(answer).trim();
  // The answer is now a bullet on the entry (profile or application-only), hidden here until accepted.
  draft.selection.hiddenBullets = [...new Set([...(draft.selection.hiddenBullets || []), evidenceId])];
  draft.suggestions.push({
    id: newId('sg'), type: 'new_bullet', targetEntryId: q.entryId, targetBulletId: evidenceId, originalText: '', proposedText: text,
    evidenceIds: [evidenceId], requirementIds: q.requirementIds, reason: 'Written from your answer. Check that it describes exactly what you did.',
    state: 'pending', editedText: null, locked: false, source: 'answer',
  });
  return { text };
}

/** Rebuild match statuses after evidence changes, without a model call. */
export function refreshMatches(draft, profile, job) {
  const eff = effectiveProfile(profile, draft.extraEvidence);
  const fresh = matchAll(job.requirements, eff);
  const prev = new Map(draft.matches.map((m) => [m.requirementId, m]));
  draft.matches = fresh.map((f) => (RANK[f.status] > RANK[prev.get(f.requirementId)?.status ?? 'no_evidence'] ? f : { ...prev.get(f.requirementId), status: prev.get(f.requirementId)?.status ?? f.status }));
  draft.eligibility = job.requirements.filter((r) => r.category === 'eligibility').map((r) => evaluateEligibility(r, eff));
  return draft;
}

/** Selection for the renderer, from the draft's review state. */
export function draftToSelection(draft) {
  const bulletText = {};
  const extraBullets = {};
  const hidden = new Set(draft.selection?.hiddenBullets || []);
  for (const s of draft.suggestions) {
    if (s.type === 'new_bullet' && s.targetBulletId && s.state !== 'accepted') { hidden.add(s.targetBulletId); continue; }
    if (s.state !== 'accepted') continue;
    const text = (s.editedText ?? s.proposedText).trim();
    if (s.targetBulletId) { bulletText[s.targetBulletId] = text; hidden.delete(s.targetBulletId); }
    else (extraBullets[s.targetEntryId] ||= []).push({ id: s.id, text });
  }
  return { ...draft.selection, hiddenBullets: [...hidden], bulletText, extraBullets };
}

export const demoProvider = {
  name: 'demo',
  model: null,
  async extractJob(text, meta) {
    const { extractRequirementsByRules } = await import('./extract-rules.js');
    return extractRequirementsByRules(text, meta);
  },
  async draft({ requirements, ruleMatches, profile, maxQuestions, askedBefore }) {
    return {
      matches: ruleMatches,
      suggestions: ruleSuggestions(requirements, ruleMatches, profile),
      questions: ruleQuestions(requirements, ruleMatches, profile, askedBefore).slice(0, maxQuestions),
    };
  },
};
