import { route, json, rateLimit, clientIp, boundedBody } from '@/lib/server/http';
import { extractResumeText, MAX_UPLOAD_BYTES } from '@/lib/importer/extract';
import { parseResumeText } from '@/lib/importer/parse-resume';
import { JobAnalysisSchema } from '@/lib/analysis/schemas';
import { runAtsCheck } from '@/lib/analysis/ats-check';
import { emptyProfile } from '@/lib/resume/schema';
import { HttpError } from '@/lib/server/errors';

export const runtime = 'nodejs';

export const POST = route(async ({ req: incoming }) => {
  rateLimit(`ats:${clientIp(incoming)}`, 20, 10 * 60 * 1000);
  const req = await boundedBody(incoming, MAX_UPLOAD_BYTES + 256 * 1024);
  let text = '';
  let job = null;

  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    const form = await req.formData();
    const file = form.get('file');
    const rawText = form.get('text');
    const rawJob = form.get('job');
    if (rawJob && typeof rawJob === 'string') {
      try { job = JSON.parse(rawJob); } catch { job = null; }
    }
    if (file && typeof file !== 'string') {
      if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, 'The file is larger than 5 MB.');
      text = await extractResumeText(Buffer.from(await file.arrayBuffer()), file.name);
    } else if (typeof rawText === 'string') {
      text = rawText.slice(0, 40000);
    } else {
      throw new HttpError(400, 'Upload a resume file or paste your resume text.');
    }
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text || '').slice(0, 40000);
    job = body.job || null;
  }

  if (text.replace(/\s/g, '').length < 100) {
    throw new HttpError(400, 'Resume text is too short. Upload a full resume or paste at least 100 characters.');
  }

  const parsed = parseResumeText(text);
  const profile = parsed.profile || emptyProfile();
  const checkedJob = job == null ? null : JobAnalysisSchema.parse(job);
  const ats = runAtsCheck(text, profile, checkedJob);

  return json({
    ats,
    parsedOk: Boolean(parsed.profile),
    profile,
    counts: parsed.counts,
  });
}, { auth: false });
