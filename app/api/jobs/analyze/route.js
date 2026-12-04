// Public: visitors can preview a job before signing in. Nothing is stored per user here.
// In production, unauthenticated previews use the rule-based analyzer unless ALLOW_PUBLIC_AI=1,
// preventing anonymous OpenRouter credit drain; signed-in users (and saved applications) use full AI.
import { route, json, rateLimit, clientIp, readJson } from '@/lib/server/http';
import { intakeUrl, intakeText } from '@/lib/intake/intake';
import { analyzeJobText } from '@/lib/server/jobs';
import { getProvider } from '@/lib/ai/provider';
import { demoProvider } from '@/lib/analysis/draft';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = route(async ({ req, user }) => {
  if (user) {
    rateLimit(`analyze-user:${user.id}`, 30, 10 * 60 * 1000);
  } else {
    rateLimit(`analyze:${clientIp(req)}`, 15, 10 * 60 * 1000);
  }
  const body = await readJson(req, 64 * 1024).catch((err) => {
    if (err?.status === 413 || err?.status === 408) throw err;
    return {};
  });
  const intake = body.url ? await intakeUrl(String(body.url).slice(0, 2000)) : intakeText(String(body.text || '').slice(0, 30000));
  if (intake.kind !== 'job') return json(intake);
  const j = intake.job;
  const allowPublicAi = process.env.NODE_ENV !== 'production' || process.env.ALLOW_PUBLIC_AI === '1';
  const provider = user || allowPublicAi ? getProvider() : demoProvider;
  const analysis = await analyzeJobText(
    j.description,
    { company: j.company, title: j.title, location: j.location, employmentType: j.employmentType },
    { provider }
  );
  if (!analysis.requirements.length) {
    return json({ kind: 'fallback', reason: 'insufficient', message: 'We read the page but couldn’t find any requirements in it.' });
  }
  return json({
    kind: 'job',
    job: {
      ...analysis,
      description: j.description,
      source: j.source,
      notes: j.notes,
      sourceType: body.url ? 'url' : 'text',
      sourceUrl: body.url ? intake.sourceUrl : null,
      finalUrl: body.url ? intake.finalUrl : null,
    },
  });
}, { auth: false });
