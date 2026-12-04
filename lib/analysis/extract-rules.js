// Rule-based requirement extraction (demo mode and fallback for tests).
// It only lifts lines that the employer wrote; it never generates requirements.
import { detectTerms } from './lexicon.js';

const HEADINGS = [
  { re: /^(eligibility|who can apply|who should apply|eligibility criteria|batch|criteria)\b/i, cat: 'eligibility' },
  { re: /^(nice to have|good to have|preferred|bonus|plus|preferred qualifications|brownie points|it'?s a plus|added advantage)/i, cat: 'preferred' },
  { re: /^(requirements|required|must have|must-have|qualifications|what you('|’)ll need|what we('|’)re looking for|what we are looking for|skills|you have|minimum qualifications|basic qualifications|who you are|technical skills)/i, cat: 'required' },
  { re: /^(responsibilities|what you('|’)ll do|what you will do|role|key responsibilities|the role|your role|day to day|job description)/i, cat: 'responsibility' },
  { re: /^(about|about us|about the company|benefits|perks|stipend|compensation|how to apply|apply|why join|location|duration|salary|ctc)/i, cat: null },
];

// Case-sensitive so that "be able to" is never read as the B.E. degree.
export const DEGREE_RE = /\b(?:B\.?\s?Tech|B\.E\.?|BE|BCA|MCA|M\.?\s?Tech|B\.?Sc|M\.?Sc|BBA|MBA|Diploma)\b/;
const BULLET = /^\s*(?:[-*•·▪◦‣–—]|\d+[.)]|[a-z][.)])\s+/;

export function eligibilityInfo(line) {
  const l = line.toLowerCase();
  const years = [...line.matchAll(/\b(20[2-3]\d)\b/g)].map((m) => Number(m[1]));
  if (/\b(batch|graduat\w*|pass(ing)?[- ]?out|passout|class of|year of passing)\b/.test(l) && years.length) {
    // Expand ranges like "2024-2026" / "2024 to 2026"
    const range = line.match(/\b(20[2-3]\d)\s*(?:-|–|to)\s*(20[2-3]\d)\b/);
    let ys = years;
    if (range) { ys = []; for (let y = Number(range[1]); y <= Number(range[2]); y++) ys.push(y); }
    return { eligibilityType: 'graduation_year', years: [...new Set(ys)] };
  }
  if (DEGREE_RE.test(line) || /\b(degree|bachelor'?s?|master'?s?)\b/.test(l)) return { eligibilityType: 'degree', years: [] };
  if (/\b(work authori[sz]ation|visa|citizen|right to work)\b/.test(l)) return { eligibilityType: 'work_authorization', years: [] };
  if (/\b(available|availability|duration|months?|weeks?|full[- ]time|immediate joiner|joining)\b/.test(l)) return { eligibilityType: 'availability', years: [] };
  if (/\b(on-?site|relocat|office|based in|location|remote|hybrid)\b/.test(l)) return { eligibilityType: 'location', years: [] };
  return null;
}

function headingOf(line) {
  const t = line.replace(/[:：\-–—]+\s*$/, '').replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
  if (t.length > 60 || BULLET.test(line)) return undefined;
  for (const h of HEADINGS) if (h.re.test(t)) return h.cat;
  return undefined;
}

function label(quote) {
  const terms = detectTerms(quote);
  let t = quote.replace(/^(strong|good|solid|basic|working|hands-on)?\s*(knowledge|understanding|fundamentals|experience|familiarity|exposure|proficiency)\s+(of|in|with)\s+/i, '');
  t = t.replace(/^(must|should)\s+(be able to|have)\s+/i, '');
  t = t.charAt(0).toUpperCase() + t.slice(1);
  if (t.length > 70) t = terms.length ? terms.join(', ') : `${t.slice(0, 67)}…`;
  return t.replace(/[.;]$/, '');
}

export function extractRequirementsByRules(jobText, meta = {}) {
  const lines = String(jobText).split(/\r?\n/);
  let cat = null;
  const reqs = [];
  let n = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const h = headingOf(line);
    if (h !== undefined) { cat = h; continue; }
    const quote = line.replace(BULLET, '').trim();
    if (quote.length < 4 || quote.length > 300) continue;
    const elig = eligibilityInfo(quote);
    let category = cat;
    // Explicit eligibility conditions are eligibility wherever they appear.
    if (elig && (cat === 'eligibility' || elig.eligibilityType === 'graduation_year' || (elig.eligibilityType === 'degree' && DEGREE_RE.test(quote) && cat !== 'responsibility'))) category = 'eligibility';
    if (!category) continue;
    if (category !== 'eligibility' && !BULLET.test(raw) && cat !== 'eligibility') {
      // Prose paragraph under a heading: keep only if it names a concrete skill.
      if (!detectTerms(quote).length) continue;
    }
    n++;
    reqs.push({
      id: `req_${n}`,
      category,
      label: label(quote),
      quote,
      eligibilityType: category === 'eligibility' ? (elig?.eligibilityType || 'other') : null,
      years: category === 'eligibility' ? (elig?.years || []) : [],
    });
  }
  const first = lines.find((l) => l.trim())?.trim() || '';
  let company = meta.company || '';
  let title = meta.title || '';
  const m = first.match(/^(.{2,60}?)\s+(?:–|-|—|\||is hiring(?: an?| for)?)\s+(.{3,100}?)!?$/);
  if (!company && m) { company = m[1].trim(); title = title || m[2].replace(/\(.*?\)/g, '').trim(); }
  const loc = String(jobText).match(/^\s*location\s*:\s*(.+)$/im);
  return { company, title, location: meta.location || loc?.[1]?.trim() || '', employmentType: meta.employmentType || (/intern/i.test(title || first) ? 'Internship' : ''), requirements: reqs };
}
