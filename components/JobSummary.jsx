'use client';
import { Status } from './ui';

const GROUPS = [
  { key: 'eligibility', title: 'Eligibility', cats: ['eligibility'] },
  { key: 'required', title: 'Required skills and responsibilities', cats: ['required', 'responsibility'] },
  { key: 'preferred', title: 'Preferred', cats: ['preferred'] },
  { key: 'unclear', title: 'Unclear whether required', cats: ['unclear'] },
];
const SOURCE = { visible_text: 'the job page text', structured_data: 'the job page’s structured data (the visible page had no full description)', pasted: 'the text you pasted' };

export function sourceLabel(job) {
  return SOURCE[job.source] || (job.sourceType === 'url' ? 'the job page' : 'pasted text');
}

export default function JobSummary({ job, eligibility, compact = false }) {
  const eligById = new Map((eligibility || []).map((e) => [e.requirementId, e]));
  return (
    <div className="space-y-5">
      {GROUPS.map((g) => {
        const reqs = job.requirements.filter((r) => g.cats.includes(r.category));
        if (!reqs.length) return null;
        return (
          <div key={g.key}>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink-muted">{g.title}</h3>
            <ul className="space-y-2">
              {reqs.map((r) => {
                const e = eligById.get(r.id);
                return (
                  <li key={r.id} className="rounded-xl border border-emerald-200/75 bg-white/75 px-3.5 py-2.5 backdrop-blur-sm">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">{r.label}</span>
                      {e && <Status value={e.status} />}
                      {!e && r.category === 'responsibility' && <span className="text-xs text-ink-muted">Responsibility</span>}
                    </div>
                    {!compact && <blockquote className="mt-1 border-l-2 border-emerald-300 pl-2.5 text-[13px] text-ink-muted">“{r.quote}”</blockquote>}
                    {e && <p className="mt-1 text-[13px] text-ink-soft">{e.explanation}</p>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
