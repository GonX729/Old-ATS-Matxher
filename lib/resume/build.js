// Builds the renderer's ResumeDoc from the master profile plus the per-application
// selection (which entries are included, order, approved bullet text).
import { SECTION_KEYS, SECTION_TITLES } from './schema.js';

const KIND_LABEL = {
  internship: 'Internship', employment: 'Full-time', freelance: 'Freelance', volunteer: 'Volunteer',
  personal: 'Personal project', academic: 'Academic project', team: 'Team project',
  hackathon: 'Hackathon project', 'open-source': 'Open-source contribution', coursework: 'Coursework project',
};

const range = (a, b) => [a, b].filter(Boolean).join(' – ');

/**
 * @param profile master profile
 * @param sel {
 *   sectionOrder?: string[],
 *   excluded?: string[]           // entry IDs (experience/project/education/cert/achievement/skill) left out
 *   hiddenBullets?: string[]      // bullet IDs left out
 *   bulletText?: Record<id,text>  // approved replacement text, keyed by bullet ID
 *   bulletOrder?: Record<entryId, bulletId[]>
 *   entryOrder?: Record<sectionKey, entryId[]>
 *   extraBullets?: Record<entryId, {id,text}[]>  // approved new bullets (must cite evidence elsewhere)
 * }
 */
export function buildResumeDoc(profile, sel = {}) {
  const excluded = new Set(sel.excluded || []);
  const hidden = new Set(sel.hiddenBullets || []);
  const bulletText = sel.bulletText || {};
  const order = (sel.sectionOrder && sel.sectionOrder.length ? sel.sectionOrder : SECTION_KEYS).filter((k) => SECTION_KEYS.includes(k));
  for (const k of SECTION_KEYS) if (!order.includes(k)) order.push(k);

  const orderEntries = (key, list) => {
    const o = sel.entryOrder?.[key];
    const kept = list.filter((e) => !excluded.has(e.id));
    if (!o) return kept;
    const pos = new Map(o.map((id, i) => [id, i]));
    return [...kept].sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
  };
  const bullets = (entryId, list) => {
    const extra = sel.extraBullets?.[entryId] || [];
    let all = [...list, ...extra].filter((b) => !hidden.has(b.id));
    const o = sel.bulletOrder?.[entryId];
    if (o) {
      const pos = new Map(o.map((id, i) => [id, i]));
      all = all.sort((a, b) => (pos.get(a.id) ?? 1e6) - (pos.get(b.id) ?? 1e6));
    }
    return all.map((b) => ({ id: b.id, text: (bulletText[b.id] ?? b.text).trim() })).filter((b) => b.text);
  };

  const sections = [];
  for (const key of order) {
    let items = [];
    let lines = [];
    if (key === 'education') {
      items = orderEntries(key, profile.education).map((e) => ({
        id: e.id,
        title: e.institution,
        subtitle: [[e.degree, e.field].filter(Boolean).join(' in '), e.score].filter(Boolean).join(' · '),
        meta: e.status === 'expected' && e.endYear ? `${range(e.startYear, '')}${e.startYear ? ' – ' : ''}Expected ${e.endYear}` : range(e.startYear, e.endYear),
        metaRight2: e.location || '',
        url: '',
        bullets: e.coursework?.length ? [{ id: `${e.id}__cw`, text: `Relevant coursework: ${e.coursework.join(', ')}` }].filter((b) => !hidden.has(b.id)) : [],
      }));
    } else if (key === 'experience') {
      items = orderEntries(key, profile.experience).map((x) => ({
        id: x.id,
        title: x.title,
        subtitle: `${x.organization} (${KIND_LABEL[x.kind]})`,
        meta: range(x.start, x.end),
        metaRight2: x.location || '',
        url: '',
        bullets: bullets(x.id, x.bullets),
      }));
    } else if (key === 'projects') {
      items = orderEntries(key, profile.projects).map((p) => ({
        id: p.id,
        title: p.title,
        subtitle: [KIND_LABEL[p.kind] + (p.role ? ` – ${p.role}` : ''), p.tech.join(', ')].filter(Boolean).join(' | '),
        meta: p.date || '',
        metaRight2: '',
        url: p.url || '',
        bullets: bullets(p.id, p.contributions),
      }));
    } else if (key === 'skills') {
      const skills = profile.skills.filter((s) => !excluded.has(s.id));
      const groups = new Map();
      for (const s of skills) {
        const g = s.category || 'Skills';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(s.name);
      }
      lines = [...groups].map(([label, names]) => ({ label, text: names.join(', ') }));
    } else if (key === 'certifications') {
      items = orderEntries(key, profile.certifications).map((c) => ({
        id: c.id, title: c.name, subtitle: c.issuer || '', meta: c.date || '', metaRight2: '', url: c.url || '', bullets: [],
      }));
    } else if (key === 'achievements') {
      const kept = orderEntries(key, profile.achievements);
      if (kept.length) items = [{ id: 'achievements', title: '', subtitle: '', meta: '', metaRight2: '', url: '', bullets: kept.map((a) => ({ id: a.id, text: bulletText[a.id] ?? a.text })) }];
    }
    // Empty sections disappear entirely.
    if (items.length || lines.length) sections.push({ key, title: SECTION_TITLES[key], items, lines });
  }
  return { contact: profile.contact, sections };
}
