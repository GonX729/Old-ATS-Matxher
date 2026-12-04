// Deterministic requirement ↔ evidence matching and entry selection.
import { detectTerms, withImplied, relatedTo } from './lexicon.js';
import { indexEvidence } from '../resume/schema.js';

const USAGE_KINDS = new Set(['experience', 'experience_bullet', 'project', 'project_contribution', 'certification', 'achievement', 'education']);
const STOP = new Set('with that this from have will your their into about using used work working able strong good basic knowledge understanding experience familiarity exposure such other team teams new our and the for are you'.split(' '));
const words = (s) => new Set(String(s).toLowerCase().replace(/['’]s\b/g, '').match(/[a-z][a-z+#.]{3,}/g)?.map((w) => w.replace(/s$/, '')).filter((w) => !STOP.has(w)) || []);

export function evidenceTerms(profile) {
  const idx = indexEvidence(profile);
  const out = [];
  for (const [id, ev] of idx) {
    let text = ev.text;
    if (ev.kind === 'project') text = [ev.entry.title, ev.entry.summary, ev.entry.tech.join(', ')].join(' ');
    const explicit = detectTerms(text);
    out.push({ id, kind: ev.kind, text: ev.text, parentId: ev.parent?.id || null, explicit, implied: withImplied(explicit), usage: USAGE_KINDS.has(ev.kind) });
  }
  return out;
}

const isAnyOf = (quote, terms) => terms.length > 1 && /\bor\b|\//i.test(quote);

export function matchRequirement(req, evidence) {
  const terms = detectTerms(req.quote);
  if (!terms.length) {
    const rw = words(req.quote);
    const hits = evidence.filter((e) => e.usage && e.kind !== 'project' && [...words(e.text)].filter((w) => rw.has(w)).length >= 2);
    if (hits.length) return { requirementId: req.id, status: 'needs_confirmation', evidenceIds: hits.slice(0, 3).map((h) => h.id), explanation: 'This is a general responsibility. Some of your entries look related — confirm before claiming it.', terms };
    return { requirementId: req.id, status: 'no_evidence', evidenceIds: [], explanation: 'This is a general responsibility, not a specific skill. Mention it only if you have a real example.', terms };
  }
  const per = terms.map((t) => {
    const usage = evidence.filter((e) => e.usage && e.implied.has(t));
    const claim = evidence.filter((e) => e.kind === 'skill' && e.implied.has(t));
    const rel = relatedTo(t);
    const related = evidence.filter((e) => e.usage && rel.some((r) => e.explicit.includes(r)) && !e.implied.has(t));
    const relNames = [...new Set(related.flatMap((e) => rel.filter((r) => e.explicit.includes(r))))];
    return { term: t, usage, claim, related, relNames, level: usage.length ? 2 : claim.length || related.length ? 1 : 0 };
  });
  const anyOf = isAnyOf(req.quote, terms);
  const level = anyOf ? Math.max(...per.map((p) => p.level)) : Math.min(...per.map((p) => p.level));
  const someEvidence = per.some((p) => p.level > 0);
  const pick = (arr) => [...new Set(arr.map((e) => e.id))];
  const bestUsage = (p) => {
    const specific = p.usage.filter((e) => e.kind !== 'project' && e.kind !== 'experience');
    return (specific.length ? specific : p.usage).slice(0, 3);
  };
  const evidenceIds = pick(per.flatMap((p) => (p.level === 2 ? bestUsage(p) : [...p.related.slice(0, 2), ...p.claim.slice(0, 1)])));
  const sup = per.filter((p) => p.level === 2).map((p) => p.term);
  const claimOnly = per.filter((p) => p.level === 1 && p.claim.length && !p.related.length).map((p) => p.term);
  const relOnlyP = per.filter((p) => p.level === 1 && p.related.length);
  const relOnly = relOnlyP.map((p) => p.term);
  const none = per.filter((p) => p.level === 0).map((p) => p.term);
  const parts = [];
  if (sup.length) parts.push(`${list(sup)} ${sup.length > 1 ? 'are' : 'is'} backed by your projects or experience.`);
  const satisfied = anyOf && level === 2;
  if (!satisfied) for (const p of relOnlyP) parts.push(`${p.term}: you have related work (${list(p.relNames)}), but your profile doesn't say you did this directly.`);
  if (claimOnly.length && !satisfied) parts.push(`${list(claimOnly)} ${claimOnly.length > 1 ? 'are' : 'is'} in your skills list, but no entry shows how you used ${claimOnly.length > 1 ? 'them' : 'it'}.`);
  if (none.length && !satisfied) parts.push(`No evidence yet for ${list(none)}.`);
  const status = level === 2 ? 'supported' : level === 1 || (!anyOf && someEvidence) ? 'needs_confirmation' : 'no_evidence';
  return { requirementId: req.id, status, evidenceIds, explanation: parts.join(' '), terms, detail: { sup, relOnly, claimOnly, none } };
}

const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

export function matchAll(requirements, profile) {
  const ev = evidenceTerms(profile);
  return requirements.filter((r) => r.category !== 'eligibility').map((r) => matchRequirement(r, ev));
}

const WEIGHT = { required: 3, responsibility: 2, preferred: 1, unclear: 1 };

/** Score experience/project entries by the requirements their evidence supports. */
export function scoreEntries(profile, requirements, matches) {
  const reqById = new Map(requirements.map((r) => [r.id, r]));
  const owner = new Map();
  for (const x of profile.experience) { owner.set(x.id, x.id); x.bullets.forEach((b) => owner.set(b.id, x.id)); }
  for (const p of profile.projects) { owner.set(p.id, p.id); p.contributions.forEach((c) => owner.set(c.id, p.id)); }
  const score = new Map();
  const bulletScore = new Map();
  for (const m of matches) {
    const w = (WEIGHT[reqById.get(m.requirementId)?.category] || 1) * (m.status === 'supported' ? 1 : m.status === 'needs_confirmation' ? 0.5 : 0);
    if (!w) continue;
    const seenEntries = new Set();
    for (const id of m.evidenceIds) {
      const o = owner.get(id);
      if (!o) continue;
      if (!seenEntries.has(o)) { score.set(o, (score.get(o) || 0) + w); seenEntries.add(o); }
      if (id !== o) bulletScore.set(id, (bulletScore.get(id) || 0) + w);
    }
  }
  return { score, bulletScore };
}

export function computeSelection(profile, requirements, matches, { maxProjects = 3 } = {}) {
  const { score, bulletScore } = scoreEntries(profile, requirements, matches);
  const s = (id) => score.get(id) || 0;
  const stable = (arr) => arr.map((e, i) => ({ e, i })).sort((a, b) => s(b.e.id) - s(a.e.id) || a.i - b.i).map((x) => x.e);
  const projects = stable(profile.projects);
  const relevant = projects.filter((p) => s(p.id) > 0);
  const keep = new Set((relevant.length >= 2 ? relevant : projects).slice(0, Math.max(maxProjects, Math.min(2, projects.length))).map((p) => p.id));
  const bulletOrder = {};
  for (const e of [...profile.experience, ...profile.projects]) {
    const bl = e.bullets || e.contributions;
    bulletOrder[e.id] = bl.map((b, i) => ({ b, i })).sort((a, b) => (bulletScore.get(b.b.id) || 0) - (bulletScore.get(a.b.id) || 0) || a.i - b.i).map((x) => x.b.id);
  }
  return {
    sectionOrder: ['education', 'experience', 'projects', 'skills', 'certifications', 'achievements'],
    entryOrder: { experience: stable(profile.experience).map((e) => e.id), projects: projects.map((p) => p.id) },
    excluded: profile.projects.filter((p) => !keep.has(p.id)).map((p) => p.id),
    bulletOrder,
    scores: Object.fromEntries(score),
  };
}
