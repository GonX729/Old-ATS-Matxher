// Job analysis with caching by (analysis version, provider, model, content).
import crypto from 'node:crypto';
import { withService } from '../db/index.js';
import { getProvider } from '../ai/provider.js';
import { ANALYSIS_VERSION } from '../analysis/draft.js';
import { JobAnalysisSchema } from '../analysis/schemas.js';
import { once } from './inflight.js';
import { log } from './log.js';

export const contentHash = (text) => crypto.createHash('sha256').update(String(text).replace(/\s+/g, ' ').trim()).digest('hex');

export async function analyzeJobText(description, meta = {}, { provider = getProvider(), useCache = true } = {}) {
  const hash = contentHash(description);
  const key = `${ANALYSIS_VERSION}:${provider.name}:${provider.model || '-'}:${hash}`;
  return once(`analyze:${key}`, async () => {
    if (useCache && process.env.DATABASE_URL) {
      const hit = await withService((c) => c.query('select analysis from app_private.job_analysis_cache where cache_key = $1', [key])).catch(() => null);
      if (hit?.rowCount) { log('job_analysis', { cache: 'hit', provider: provider.name }); return finish(hit.rows[0].analysis); }
    }
    const t0 = Date.now();
    const raw = await provider.extractJob(description, meta);
    const analysis = JobAnalysisSchema.parse({ company: raw.company, title: raw.title, location: raw.location, employmentType: raw.employmentType, requirements: raw.requirements });
    const stored = { ...analysis, provider: provider.name, model: raw.model || provider.model || null, analysisVersion: ANALYSIS_VERSION, contentHash: hash };
    log('job_analysis', { cache: 'miss', provider: provider.name, ms: Date.now() - t0, requirements: analysis.requirements.length });
    if (useCache && process.env.DATABASE_URL) await withService((c) => c.query('insert into app_private.job_analysis_cache(cache_key, analysis, provider) values ($1, $2, $3) on conflict do nothing', [key, stored, provider.name])).catch(() => {});
    return finish(stored);
  });
  function finish(a) {
    // Page metadata (structured data / heading) wins over model guesses when present.
    return { ...a, company: meta.company || a.company, title: meta.title || a.title, location: meta.location || a.location, employmentType: meta.employmentType || a.employmentType };
  }
}
