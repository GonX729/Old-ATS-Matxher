// Deterministic eligibility checks. A conflict requires an explicit condition AND a
// confirmed contradicting fact; missing information is "unknown", never a conflict.
import { DEGREE_RE } from './extract-rules.js';

const DEGREE_GROUPS = [
  { key: 'btech', re: /\b(B\.?\s?Tech|B\.E\.?|BE|Bachelor of (Technology|Engineering))\b/i },
  { key: 'bca', re: /\b(BCA|Bachelor of Computer Applications)\b/i },
  { key: 'bsc', re: /\b(B\.?\s?Sc|Bachelor of Science)\b/i },
  { key: 'mtech', re: /\b(M\.?\s?Tech|M\.E\.?|Master of (Technology|Engineering))\b/i },
  { key: 'mca', re: /\b(MCA|Master of Computer Applications)\b/i },
  { key: 'msc', re: /\b(M\.?\s?Sc|Master of Science)\b/i },
  { key: 'mba', re: /\bMBA\b/i },
  { key: 'bba', re: /\bBBA\b/i },
  { key: 'diploma', re: /\bDiploma\b/i },
];
const groupsIn = (s) => DEGREE_GROUPS.filter((g) => g.re.test(s || '')).map((g) => g.key);

export function candidateGraduationYear(profile) {
  const years = profile.education.map((e) => Number(String(e.endYear).match(/20\d\d/)?.[0])).filter(Boolean);
  return years.length ? Math.max(...years) : null;
}

export function evaluateEligibility(req, profile) {
  const base = { requirementId: req.id };
  if (req.eligibilityType === 'graduation_year' && req.years?.length) {
    const y = candidateGraduationYear(profile);
    if (!y) return { ...base, status: 'unknown', explanation: 'Add your graduation year to your profile to check this.' };
    if (req.years.includes(y)) return { ...base, status: 'meets', explanation: `Your profile says you graduate in ${y}.` };
    return { ...base, status: 'conflict', explanation: `The posting accepts the ${req.years.join(' / ')} batch. Your profile says you graduate in ${y}.` };
  }
  if (req.eligibilityType === 'degree') {
    const wanted = groupsIn(req.quote);
    const have = profile.education.flatMap((e) => groupsIn(e.degree));
    if (!wanted.length || !have.length) return { ...base, status: 'unknown', explanation: have.length ? 'Check whether your degree and branch qualify.' : 'Add your degree to your profile to check this.' };
    if (!have.some((h) => wanted.includes(h))) return { ...base, status: 'conflict', explanation: `The posting asks for ${req.quote.match(DEGREE_RE)?.[0] || 'a specific degree'}. Your profile lists ${profile.education.map((e) => e.degree).filter(Boolean).join(', ')}.` };
    return { ...base, status: 'meets', explanation: /related|any|equivalent/i.test(req.quote) ? 'Your degree is listed. Check that your branch counts as related.' : 'Your degree is listed in the posting.' };
  }
  const what = { location: 'location or work-mode condition', availability: 'availability condition', work_authorization: 'work-authorization condition' }[req.eligibilityType] || 'condition';
  return { ...base, status: 'unknown', explanation: `Instanhire can't confirm this ${what} from a resume. Check it yourself before applying.` };
}
