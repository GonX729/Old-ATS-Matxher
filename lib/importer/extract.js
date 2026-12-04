// Uploaded resume → plain text. The original file is never stored.
import { spawn } from 'node:child_process';
import { HttpError } from '../server/errors.js';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

const MAX_TEXT_BYTES = 512 * 1024;
const MAX_ACTIVE_PARSERS = 2;
let activeParsers = 0;

function parseDocument(command, args, input) {
  if (activeParsers >= MAX_ACTIVE_PARSERS) throw new HttpError(503, 'Document parser is busy. Please try again.');
  const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
  activeParsers++;
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let failure;
    const stop = (message) => {
      if (failure) return;
      failure = new Error(message);
      child.kill('SIGKILL');
    };
    const timeout = setTimeout(() => stop('Document parsing timed out'), 15000);
    child.stdout.on('data', (chunk) => {
      if (failure) return;
      size += chunk.length;
      if (size > MAX_TEXT_BYTES) stop('Document text is too large');
      else chunks.push(chunk);
    });
    child.on('error', (error) => { failure ||= error; });
    child.on('close', (code) => {
      clearTimeout(timeout);
      activeParsers--;
      if (failure || code !== 0) reject(failure || new Error('Document parsing failed'));
      else resolve(Buffer.concat(chunks, size).toString('utf8'));
    });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

const readDocx = `
  const mammoth = require('mammoth');
  const fs = require('node:fs');
  mammoth.extractRawText({ buffer: fs.readFileSync(0) }).then(
    ({ value }) => process.stdout.write(value),
    () => { process.exitCode = 1; },
  );
`;

export async function extractResumeText(buf, filename = '') {
  if (!buf?.length) throw new HttpError(400, 'The file is empty.');
  if (buf.length > MAX_UPLOAD_BYTES) throw new HttpError(413, 'The file is larger than 5 MB.');
  const isPdf = buf.subarray(0, 5).toString() === '%PDF-';
  const isZip = buf[0] === 0x50 && buf[1] === 0x4b;
  const isPlain = /\.(txt|tex|md)$/i.test(filename);
  let text;
  if (isPdf) {
    const args = ['-enc', 'UTF-8', '-', '-'];
    try {
      text = process.platform === 'linux'
        ? await parseDocument('prlimit', ['--cpu=12', '--as=536870912', '--', 'pdftotext', ...args], buf)
        : await parseDocument('pdftotext', args, buf);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(422, 'We couldn’t read this PDF (pdftotext is not available or the PDF is scanned). Upload a DOCX/TXT/TEX file or paste your resume text.');
    }
  } else if (isZip && /\.docx$/i.test(filename || '.docx')) {
    try {
      text = await parseDocument(process.execPath, ['--max-old-space-size=96', '-e', readDocx], buf);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw new HttpError(422, 'We couldn’t read this DOCX file. Paste your resume text or enter details manually.');
    }
  } else if (isPlain) {
    if (buf.length > MAX_TEXT_BYTES) throw new HttpError(413, 'The document text is too large.');
    text = buf.toString('utf8');
  } else {
    throw new HttpError(415, 'Upload a DOCX, PDF, TXT, or TEX file.');
  }
  const letters = (text.match(/[A-Za-z]/g) || []).length;
  if (letters < 150) {
    throw new HttpError(422, isPdf
      ? 'This PDF has almost no selectable text — it is probably a scanned image. Paste your resume text or enter details manually.'
      : 'This document has almost no text. Paste your resume text or enter details manually.');
  }
  return text;
}
