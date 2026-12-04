#!/usr/bin/env node
// Phase 1 vertical slice: approved structured content → PDF + .tex + extracted text.
// Usage: node scripts/render-fixture.mjs fixtures/profiles/ananya.json [outDir]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ProfileSchema } from '../lib/resume/schema.js';
import { buildResumeDoc } from '../lib/resume/build.js';
import { renderResume } from '../lib/latex/pipeline.js';

const [input = 'fixtures/profiles/ananya.json', outDir = 'out'] = process.argv.slice(2);
const profile = ProfileSchema.parse(JSON.parse(await readFile(input, 'utf8')));
const doc = buildResumeDoc(profile);
const t0 = Date.now();
const { tex, pdf, text, check } = await renderResume(doc);
await mkdir(outDir, { recursive: true });
const base = path.join(outDir, path.basename(input, '.json'));
await writeFile(`${base}.tex`, tex);
await writeFile(`${base}.pdf`, pdf);
await writeFile(`${base}.txt`, text);
console.log(`Rendered ${base}.pdf (${pdf.length} bytes, ${check.pages} page(s)) in ${Date.now() - t0} ms`);
console.log(`${check.label}${check.issues.length ? ':' : ''}`);
for (const i of check.issues) console.log(`  - [${i.problem}] ${i.message}`);
for (const w of check.warnings) console.log(`  ! ${w}`);
process.exitCode = check.passed ? 0 : 1;
