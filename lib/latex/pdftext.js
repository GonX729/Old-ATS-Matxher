// PDF → plain text (reading order check) using poppler's pdftotext/pdfinfo.
import { spawn } from 'node:child_process';

function pipe(cmd, args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    const chunks = [];
    let err = '';
    const t = setTimeout(() => child.kill('SIGKILL'), 15000);
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', (e) => { clearTimeout(t); reject(e); });
    child.on('close', (code) => { clearTimeout(t); code === 0 ? resolve(Buffer.concat(chunks).toString('utf8')) : reject(new Error(`${cmd} exited ${code}: ${err}`)); });
    child.stdin.end(input);
  });
}

export async function pdfToText(pdf) {
  return pipe('pdftotext', ['-enc', 'UTF-8', '-', '-'], pdf);
}

export async function pdfPageCount(pdf) {
  const info = await pipe('pdfinfo', ['-'], pdf);
  const m = info.match(/^Pages:\s+(\d+)/m);
  return m ? Number(m[1]) : null;
}
