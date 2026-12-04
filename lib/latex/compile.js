// Server-side LaTeX compilation behind a small interface. Two backends:
//  - local: spawns pdflatex in an isolated temp dir (shell escape off, timeout, limits)
//  - remote: POSTs the structured resume to LATEX_SERVICE_URL (scripts/latex-service.mjs),
//    for deployments where the web host cannot run system binaries.
import { spawn } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { renderTex } from './template.js';

const TIMEOUT_MS = Number(process.env.LATEX_TIMEOUT_MS || 20000);
const MAX_CONCURRENT = Number(process.env.LATEX_MAX_CONCURRENT || 2);
let running = 0;
const queue = [];

async function slot() {
  if (running < MAX_CONCURRENT) { running++; return; }
  if (queue.length >= MAX_CONCURRENT * 2) throw new CompileError('PDF compiler is busy. Please try again.');
  await new Promise((resolve) => queue.push(resolve));
}
function release() {
  const next = queue.shift();
  if (next) next();
  else running--;
}

export class CompileError extends Error {
  constructor(message, detail) { super(message); this.name = 'CompileError'; this.detail = detail; this.retryable = true; }
}

function run(cmd, args, { cwd, timeout, env }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    child.stdout.on('data', (d) => { if (out.length < 200000) out += d; });
    child.stderr.on('data', (d) => { if (out.length < 200000) out += d; });
    const timer = setTimeout(() => {
      try {
        if (process.platform === 'win32') child.kill('SIGKILL');
        else if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {}
      reject(new CompileError('LaTeX compilation timed out', out.slice(-2000)));
    }, timeout);
    child.on('error', (err) => { clearTimeout(timer); reject(new CompileError(`Could not start ${cmd}: ${err.message}`)); });
    child.on('close', (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

export async function compileLocal(tex) {
  await slot();
  let dir;
  try {
    dir = await mkdtemp(path.join(tmpdir(), 'roledraft-tex-'));
    await writeFile(path.join(dir, 'resume.tex'), tex, 'utf8');
    const env = {
      PATH: process.env.PATH,
      HOME: dir,
      TEXMFOUTPUT: dir,
      openout_any: 'p', // paranoid: no writes outside cwd
      openin_any: 'p',
      shell_escape: 'f',
    };
    // prlimit caps CPU seconds and address space where available (Linux).
    const usePrlimit = process.platform === 'linux' && process.env.LATEX_NO_PRLIMIT !== '1';
    const cmd = usePrlimit ? 'prlimit' : 'pdflatex';
    const args = [
      ...(usePrlimit ? ['--cpu=20', '--as=1073741824', '--fsize=52428800', '--', 'pdflatex'] : []),
      '-no-shell-escape', '-interaction=nonstopmode', '-halt-on-error', '-file-line-error', 'resume.tex',
    ];
    const { code, out } = await run(cmd, args, { cwd: dir, timeout: TIMEOUT_MS, env });
    let pdf;
    try { pdf = await readFile(path.join(dir, 'resume.pdf')); } catch {}
    if (code !== 0 || !pdf) {
      const errLine = out.split('\n').find((l) => /^!|\.tex:\d+:/.test(l)) || 'unknown error';
      throw new CompileError(`LaTeX compilation failed: ${errLine.trim()}`, out.slice(-3000));
    }
    return pdf;
  } finally {
    try {
      if (dir) await rm(dir, { recursive: true, force: true });
    } finally {
      release();
    }
  }
}

/** Compile a ResumeDoc → { tex, pdf }. Never accepts raw user LaTeX. */
export async function compileResume(doc) {
  const tex = renderTex(doc);
  if (process.env.LATEX_SERVICE_URL) {
    const res = await fetch(new URL('/compile', process.env.LATEX_SERVICE_URL), {
      method: 'POST',
      redirect: 'error',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.LATEX_SERVICE_TOKEN || ''}` },
      body: JSON.stringify({ doc }),
      signal: AbortSignal.timeout(TIMEOUT_MS + 5000),
    }).catch((err) => { throw new CompileError(`LaTeX service unreachable: ${err.message}`); });
    if (!res.ok) throw new CompileError(`LaTeX service error ${res.status}`);
    const json = await res.json();
    return { tex: json.tex, pdf: Buffer.from(json.pdfBase64, 'base64') };
  }
  return { tex, pdf: await compileLocal(tex) };
}
