// "Check PDF text": verifies that what a parser reads from the PDF contains the
// candidate name, headings, selected entries and approved bullets, in order.
import { displayUrl, normalizeUnicode } from './escape.js';

export function normalizeForCheck(s) {
  return normalizeUnicode(String(s ?? '')).text
    .replace(/\u0000ENDASH\u0000/g, '–').replace(/\u0000EMDASH\u0000/g, '—')
    .replace(/[ﬀ-ﬆ]/g, (c) => ({ 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl' }[c] || c))
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-')
    .replace(/-\s*\n\s*/g, '-') // tolerate a wrap after a hyphen
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function expectedSequence(doc) {
  const seq = [];
  if (doc.contact?.name) seq.push({ kind: 'name', text: doc.contact.name });
  for (const s of doc.sections) {
    seq.push({ kind: 'heading', text: s.title });
    for (const it of s.items) {
      if (it.title) seq.push({ kind: 'entry', text: it.title });
      if (it.title && it.meta) seq.push({ kind: 'dates', text: it.meta });
      for (const b of it.bullets) seq.push({ kind: 'bullet', text: b.text });
    }
    for (const l of s.lines) seq.push({ kind: 'skills', text: `${l.label}: ${l.text}` });
  }
  return seq;
}

export function checkPdfText(doc, pdfText, { pages } = {}) {
  const hay = normalizeForCheck(pdfText);
  const issues = [];
  let cursor = 0;
  for (const exp of expectedSequence(doc)) {
    const needle = normalizeForCheck(exp.text);
    if (!needle) continue;
    const at = hay.indexOf(needle, cursor);
    if (at >= 0) { cursor = at + needle.length; continue; }
    const anywhere = hay.indexOf(needle);
    issues.push({
      kind: exp.kind,
      text: exp.text,
      problem: anywhere >= 0 ? 'out_of_order' : 'missing',
      message: anywhere >= 0
        ? `“${short(exp.text)}” appears in the PDF text, but not in the expected position.`
        : `“${short(exp.text)}” could not be found in the PDF text.`,
    });
  }
  const c = doc.contact || {};
  for (const v of [c.email, c.phone, ...(c.links || []).map((l) => displayUrl(l.url))].filter(Boolean)) {
    if (!hay.includes(normalizeForCheck(v))) issues.push({ kind: 'contact', text: v, problem: 'missing', message: `Contact detail “${v}” is not readable in the PDF text.` });
  }
  const warnings = [];
  if (pages && pages > 1) warnings.push(`The resume is ${pages} pages. Most fresher resumes are read faster at one page — consider deselecting a project or bullet. Nothing was cut automatically.`);
  return { passed: issues.length === 0, label: issues.length === 0 ? 'PDF text check passed' : 'PDF text check found issues', issues, warnings, pages: pages ?? null };
}

const short = (s) => (s.length > 70 ? `${s.slice(0, 67)}…` : s);
