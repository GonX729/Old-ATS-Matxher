// Factual guard: a proposed resume line may only contain facts present in the
// candidate evidence it cites. Violations are reported, never silently "fixed".
import { detectTerms, withImplied } from './lexicon.js';

const STRONG_OWNERSHIP = /\b(led|lead|leading|managed|managing|spearheaded|owned|architected|headed|mentored|directed|supervised|founded|drove)\b/i;
const WEAK_VERBS = /\b(helped|assisted|contributed|supported|participated|worked on|was part of|under (a |the )?(senior|mentor|guidance))/i;
const NUM = /\d+(?:[.,]\d+)*\s*(?:%|\+|x|k|lpa|ms|s)?/gi;

const nums = (s) => (String(s).match(NUM) || []).map((n) => n.replace(/\s+/g, '').toLowerCase().replace(/,/g, ''));

export function guardSuggestion(text, evidenceTexts, { companyName } = {}) {
  const ev = evidenceTexts.join(' \n ');
  const violations = [];
  const allowed = withImplied(detectTerms(ev));
  for (const t of detectTerms(text)) if (!allowed.has(t)) violations.push(`mentions ${t}, which the cited evidence doesn't`);
  const evNums = new Set(nums(ev));
  for (const n of nums(text)) {
    const bare = n.replace(/[^0-9.]/g, '');
    if (!evNums.has(n) && ![...evNums].some((e) => e.replace(/[^0-9.]/g, '') === bare)) violations.push(`adds the number “${n}”, which isn't in the evidence`);
  }
  const own = text.match(STRONG_OWNERSHIP);
  if (own && !new RegExp(`\\b${own[1].slice(0, 4)}`, 'i').test(ev)) violations.push(`claims “${own[1]}”, a higher level of ownership than the evidence states`);
  if (WEAK_VERBS.test(ev) && !WEAK_VERBS.test(text) && evidenceTexts.length === 1) violations.push('drops the “helped / contributed” wording that describes your actual role');
  if (companyName && companyName.length > 2 && text.toLowerCase().includes(companyName.toLowerCase()) && !ev.toLowerCase().includes(companyName.toLowerCase())) violations.push(`mentions the employer (${companyName}) as if it were your experience`);
  return { ok: violations.length === 0, violations };
}
