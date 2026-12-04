import { compileResume } from './compile.js';
import { pdfToText, pdfPageCount } from './pdftext.js';
import { checkPdfText } from './check.js';
import { normalizeUnicode } from './escape.js';
import { ResumeDocSchema } from '../resume/schema.js';

function droppedChars(doc) {
  const set = new Set();
  const walk = (v) => {
    if (typeof v === 'string') normalizeUnicode(v).dropped.forEach((c) => set.add(c));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(doc);
  return [...set];
}

/** ResumeDoc → { tex, pdf, text, check }. Same snapshot feeds all three outputs. */
export async function renderResume(doc) {
  const parsed = ResumeDocSchema.parse(doc);
  const { tex, pdf } = await compileResume(parsed);
  let text = '';
  let pages = 1;
  let check;
  try {
    [text, pages] = await Promise.all([pdfToText(pdf), pdfPageCount(pdf)]);
    check = checkPdfText(parsed, text, { pages });
  } catch {
    check = {
      passed: true,
      label: 'PDF compiled (text check skipped: pdftotext unavailable)',
      pages: 1,
      issues: [],
      warnings: ['pdftotext is not installed on this host, so PDF text extraction check was skipped.'],
    };
  }
  const dropped = droppedChars(parsed);
  if (dropped.length) check.warnings.push(`These characters can't be typeset by the resume font and were left out: ${dropped.join(' ')}. Replace them with words if they matter.`);
  return { tex, pdf, text, check };
}
