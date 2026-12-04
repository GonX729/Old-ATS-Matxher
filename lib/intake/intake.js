// Job intake: URL (direct posting or careers page) or pasted text.
import { fetchPublic, FetchFailure } from './fetcher.js';
import { BlockedUrlError } from './ssrf.js';
import { classifyPage } from './parse.js';

export const PASTE_HINT = 'Paste the original hiring post or job description instead.';

export async function intakeUrl(url, opts = {}) {
  let page;
  try {
    page = await fetchPublic(url, opts);
  } catch (err) {
    if (err instanceof BlockedUrlError) return { kind: 'fallback', reason: 'blocked', message: err.message };
    if (err instanceof FetchFailure) return { kind: 'fallback', reason: err.kind, message: err.message };
    return { kind: 'fallback', reason: 'unreachable', message: 'We could not open that link.' };
  }
  const result = classifyPage({ url: page.finalUrl, status: page.status, body: page.body, contentType: page.contentType });
  return { ...result, sourceUrl: url, finalUrl: page.finalUrl };
}

export function intakeText(text) {
  const t = String(text || '').replace(/\r\n/g, '\n').trim();
  if (t.length < 80) return { kind: 'fallback', reason: 'insufficient', message: 'That text is too short to be a job description. Paste the full post, including requirements.' };
  return { kind: 'job', job: { title: '', company: '', location: '', employmentType: '', description: t.slice(0, 30000), source: 'pasted', notes: [] } };
}
