// Reads an uploaded resume once, returns extracted fields for review. The file is not stored.
import { route, json, rateLimit, boundedBody } from '@/lib/server/http';
import { extractResumeText, MAX_UPLOAD_BYTES } from '@/lib/importer/extract';
import { parseResumeText } from '@/lib/importer/parse-resume';
import { HttpError } from '@/lib/server/errors';
export const runtime = 'nodejs';

export const POST = route(async ({ req: incoming, user }) => {
  rateLimit(`resume-import:${user.id}`, 20, 10 * 60 * 1000);
  const req = await boundedBody(incoming, MAX_UPLOAD_BYTES + 256 * 1024);
  let text;
  if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') throw new HttpError(400, 'Choose a PDF or DOCX file.');
    if (file.size > MAX_UPLOAD_BYTES) throw new HttpError(413, 'The file is larger than 5 MB.');
    text = await extractResumeText(Buffer.from(await file.arrayBuffer()), file.name);
  } else {
    const body = await req.json().catch(() => ({}));
    text = String(body.text || '').slice(0, 40000);
    if (text.replace(/\s/g, '').length < 100) throw new HttpError(400, 'Paste the full text of your resume.');
  }
  const parsed = parseResumeText(text);
  if (!parsed.profile) throw new HttpError(422, 'We couldn’t organise this resume into sections. Your profile was not changed — enter details manually instead.');
  return json({ profile: parsed.profile, counts: parsed.counts });
});
