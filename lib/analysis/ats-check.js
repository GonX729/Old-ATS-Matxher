import { matchAll } from './evidence.js';
import { detectTerms } from './lexicon.js';

/**
 * Deterministic ATS readability + job-match check for an existing uploaded resume.
 */
export function runAtsCheck(rawText, profile, job = null) {
  const text = String(rawText || '');
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const hasEmail = Boolean(profile?.contact?.email || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text));
  const hasPhone = Boolean(profile?.contact?.phone || /(?:\+?\d[\d\s\-()]{8,}\d)/.test(text));
  const hasEducation = (profile?.education?.length || 0) > 0;
  const hasWorkOrProjects = (profile?.experience?.length || 0) + (profile?.projects?.length || 0) > 0;
  const hasSkills = (profile?.skills?.length || 0) > 0;

  const bullets = [
    ...(profile?.experience || []).flatMap((e) => e.bullets || []),
    ...(profile?.projects || []).flatMap((p) => p.contributions || p.bullets || []),
  ];
  const metricBullets = bullets.filter((b) => /\b\d+(?:\.\d+)?%|\b\d+x\b|\b\d{2,}\b/i.test(b.text)).length;
  const weirdChars = (text.match(/[│┃┌┐└┘├┤┬┴┼■□▪▫★☆●◦◆◇]/g) || []).length;

  const checks = [
    {
      id: 'contact',
      label: 'Contact details detected',
      passed: hasEmail && hasPhone,
      detail: hasEmail && hasPhone ? 'Email and phone number found.' : `Missing ${[!hasEmail && 'email', !hasPhone && 'phone number'].filter(Boolean).join(' and ')}.`,
    },
    {
      id: 'sections',
      label: 'Core ATS sections',
      passed: hasEducation && hasWorkOrProjects && hasSkills,
      detail: hasEducation && hasWorkOrProjects && hasSkills
        ? 'Education, Projects/Experience, and Skills sections parsed cleanly.'
        : `Could not clearly detect: ${[!hasEducation && 'Education', !hasWorkOrProjects && 'Projects/Experience', !hasSkills && 'Skills'].filter(Boolean).join(', ')}.`,
    },
    {
      id: 'bullets',
      label: 'Actionable bullets & metrics',
      passed: bullets.length >= 3 && metricBullets >= 1,
      detail: bullets.length === 0
        ? 'No bullet points detected — ATS and recruiters prefer concise bullet points.'
        : `${bullets.length} bullet${bullets.length === 1 ? '' : 's'} found (${metricBullets} with measurable numbers/metrics).`,
    },
    {
      id: 'length',
      label: 'Resume length',
      passed: words >= 180 && words <= 850,
      detail: `${words} words across ${lines.length} lines${words < 180 ? ' (too brief — add project/internship details)' : words > 850 ? ' (may spill onto 2+ pages for a fresher)' : ' (good single-page range)'}.`,
    },
    {
      id: 'formatting',
      label: 'Clean plain-text characters',
      passed: weirdChars <= 2,
      detail: weirdChars <= 2 ? 'No decorative symbols or table-drawing characters found.' : `Found ${weirdChars} special box/symbol characters that some ATS parsers scramble.`,
    },
  ];

  const passedCount = checks.filter((c) => c.passed).length;
  const formatScore = Math.round((passedCount / checks.length) * 100);

  let jobMatch = null;
  if (job?.requirements?.length) {
    const reqs = job.requirements.filter((r) => r.category !== 'eligibility');
    const matches = profile ? matchAll(reqs, profile) : [];
    const byId = new Map(matches.map((m) => [m.requirementId, m]));
    const supported = reqs.filter((r) => byId.get(r.id)?.status === 'supported');
    const partial = reqs.filter((r) => byId.get(r.id)?.status === 'needs_confirmation');
    const missing = reqs.filter((r) => {
      const st = byId.get(r.id)?.status;
      return !st || st === 'no_evidence';
    });
    const matchScore = reqs.length ? Math.round(((supported.length + partial.length * 0.5) / reqs.length) * 100) : 100;
    const missingTerms = [...new Set(missing.flatMap((r) => detectTerms(`${r.label} ${r.quote}`)))].slice(0, 12);

    jobMatch = {
      total: reqs.length,
      supportedCount: supported.length,
      partialCount: partial.length,
      missingCount: missing.length,
      matchScore,
      missingTerms,
      items: reqs.map((r) => ({
        id: r.id,
        label: r.label,
        category: r.category,
        status: byId.get(r.id)?.status || 'no_evidence',
        explanation: byId.get(r.id)?.explanation || 'Not found in your uploaded resume.',
      })),
    };
  }

  return {
    formatScore,
    passedCount,
    totalChecks: checks.length,
    words,
    checks,
    jobMatch,
  };
}
