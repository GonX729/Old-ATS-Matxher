import { describe, it, expect } from 'vitest';
import { escapeLatex, latexHref, safeUrl, displayUrl } from '../lib/latex/escape.js';
import { buildResumeDoc } from '../lib/resume/build.js';
import { renderResume } from '../lib/latex/pipeline.js';
import { renderTex } from '../lib/latex/template.js';
import { normalizeForCheck } from '../lib/latex/check.js';
import { loadProfile } from './helpers.js';

describe('LaTeX escaping', () => {
  it('escapes every special character', () => {
    expect(escapeLatex('R&D 40% $5 #1 a_b {x} ~ ^ \\')).toBe('R\\&D 40\\% \\$5 \\#1 a\\_b \\{x\\} \\textasciitilde{} \\textasciicircum{} \\textbackslash{}');
    expect(escapeLatex('C++ -- x')).toBe('C++ -{}- x');
  });
  it('neutralises LaTeX command injection', () => {
    const t = escapeLatex('\\input{/etc/passwd} \\write18{rm -rf /}');
    expect(t).not.toMatch(/\\input\{|\\write18\{/);
  });
  it('only allows http(s)/mailto URLs', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('file:///etc/passwd')).toBe('');
    expect(safeUrl('github.com/a')).toBe('https://github.com/a');
    expect(latexHref('https://x.dev/a b%{}\\')).not.toMatch(/[{}\\](?![%#~])/);
    expect(displayUrl('https://www.linkedin.com/in/x/')).toBe('linkedin.com/in/x');
  });
});

describe('render pipeline (pdflatex + pdftotext)', () => {
  it('renders fixture with contact, education, projects, bullets in order and special chars intact', async () => {
    const p = loadProfile('ananya');
    const doc = buildResumeDoc(p);
    const r = await renderResume(doc);
    expect(r.check.passed, JSON.stringify(r.check.issues)).toBe(true);
    const t = normalizeForCheck(r.text);
    for (const s of ['C++', 'HTML & CSS', '40% to 72%', 'branch & CTC', 'github.com/ananya-rao-dev/saarthi-whatsapp-tutor', "senior engineer's guidance"]) {
      expect(t).toContain(normalizeForCheck(s));
    }
    const order = ['ananya rao', 'ananya.rao.dev@example.com', 'education', 'narmada', 'experience', 'kiranakart', 'projects', 'saarthi', 'placemate', 'canteen', 'technical skills'];
    let at = -1;
    for (const o of order) { const i = t.indexOf(o, at + 1); expect(i, o).toBeGreaterThan(at); at = i; }
    expect(r.pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('drops an empty Experience section (candidate without employment)', async () => {
    const p = loadProfile('rohan');
    const doc = buildResumeDoc(p);
    expect(doc.sections.map((s) => s.key)).not.toContain('experience');
    expect(renderTex(doc)).not.toContain('Experience');
    const r = await renderResume(doc);
    expect(r.check.passed).toBe(true);
    expect(r.text).not.toMatch(/Experience/);
    expect(normalizeForCheck(r.text)).toContain('github.com/rohan-dsouza_27/quicknotes?tab=readme#setup');
  });

  it('keeps every bullet when content exceeds one page and warns instead of truncating', async () => {
    const p = loadProfile('ananya');
    const long = 'Implemented a feature with careful attention to edge cases, logging and documentation for teammates';
    p.projects = Array.from({ length: 9 }, (_, i) => ({ ...p.projects[i % 3], id: `prj_${i}`, title: `Project number ${i}`, contributions: Array.from({ length: 4 }, (_, j) => ({ id: `prj_${i}_${j}`, text: `${long} (${i}.${j})` })) }));
    const r = await renderResume(buildResumeDoc(p));
    expect(r.check.pages).toBeGreaterThan(1);
    expect(r.check.passed).toBe(true); // every bullet text still present in full
    expect(r.check.warnings.join(' ')).toMatch(/Nothing was cut/);
  });

  it('survives hostile and unusual input', async () => {
    const p = loadProfile('rohan');
    p.contact.name = 'Zoë \\textbf{Ä} D\'Souza_{x}';
    p.projects[0].contributions[0].text = 'Used C# & F# with 100% $budget ~ ^caret "quotes" -- dashes ₹500 🚀 \\input{x}';
    const r = await renderResume(buildResumeDoc(p));
    const t = normalizeForCheck(r.text);
    expect(t).toContain(normalizeForCheck('Zoë \\textbf{Ä} D\'Souza_{x}'));
    expect(t).toContain(normalizeForCheck('Used C# & F# with 100% $budget ~ ^caret "quotes" -- dashes Rs. 500'));
    expect(r.check.warnings.join(' ')).toContain('🚀');
  });

  it('reports a compile failure instead of producing output', async () => {
    const { compileLocal } = await import('../lib/latex/compile.js');
    await expect(compileLocal('\\documentclass{article}\\begin{document}\\undefinedmacro\\end{document}')).rejects.toThrow(/LaTeX compilation failed/);
  });
});

describe('reading order regression', () => {
  it('keeps the date next to a long, wrapping entry title', async () => {
    const p = loadProfile('ananya');
    p.projects[0].title = 'An Extremely Long Project Title That Will Certainly Wrap Onto A Second Line In The PDF Output Because It Goes On And On';
    p.projects[0].date = 'Mar 2025';
    const r = await renderResume(buildResumeDoc(p));
    expect(r.check.passed, JSON.stringify(r.check.issues)).toBe(true);
    const t = normalizeForCheck(r.text);
    const title = t.indexOf('goes on and on');
    expect(t.indexOf('mar 2025')).toBeGreaterThan(title);
    expect(t.indexOf('mar 2025')).toBeLessThan(t.indexOf('built a whatsapp ai tutor'));
  });
});
