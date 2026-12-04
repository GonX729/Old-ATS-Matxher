'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner, Status } from '@/components/ui';
import { recommendCoursesAndProjects } from '@/lib/analysis/recommendations';

export default function ResumeAtsChecker({ job, onUpdateTailor, onParsed }) {
  const router = useRouter();
  const { user, openLogin } = useSession();
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'paste'
  const [resumeText, setResumeText] = useState('');
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [report, setReport] = useState(null);

  async function checkFile(file) {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append('file', file);
    if (job) form.append('job', JSON.stringify(job));
    const r = await api('/api/resume/ats-check', { method: 'POST', form });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setReport(r.data);
    onParsed?.(r.data);
  }

  async function checkPasted(e) {
    e.preventDefault();
    if (busy) return;
    if (resumeText.trim().length < 100) {
      setError('Paste your full resume text (at least 100 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    const r = await api('/api/resume/ats-check', { method: 'POST', body: { text: resumeText, job } });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setReport(r.data);
    onParsed?.(r.data);
  }

  async function saveProfileAndProceed() {
    if (!report?.profile) return;
    setSaving(true);
    setError(null);
    const cur = await api('/api/profile');
    if (!cur.ok) {
      setSaving(false);
      setError(cur.error);
      return;
    }
    const saved = await api('/api/profile', { method: 'PUT', body: { data: report.profile, revision: cur.data.revision } });
    if (!saved.ok) {
      setSaving(false);
      setError(saved.error);
      return;
    }
    if (job && onUpdateTailor) {
      await onUpdateTailor(job);
      setSaving(false);
      return;
    }
    setSaving(false);
    router.push('/profile');
  }

  function handleUpdateClick() {
    if (!user) {
      openLogin(async () => { await saveProfileAndProceed(); });
      return;
    }
    saveProfileAndProceed();
  }

  const ats = report?.ats;

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="ats-check-heading">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="ats-check-heading" className="text-xl font-bold tracking-tight">Add your resume</h2>
          <p className="mt-1 text-sm leading-relaxed text-ink-soft">Check ATS readability and fill your profile from a resume file, or <a href="/profile" className="font-medium text-cobalt-700 underline">edit your profile</a>.</p>
        </div>
        <div role="tablist" aria-label="Resume input mode" className="inline-flex rounded-xl border border-line bg-cobalt-50 p-1 text-sm">
          {[['file', 'Upload file'], ['paste', 'Paste text']].map(([m, l]) => (
            <button key={m} type="button" role="tab" aria-selected={inputMode === m} onClick={() => { setInputMode(m); setError(null); }}
              className={`rounded-lg px-3 py-1 font-medium transition-colors ${inputMode === m ? 'bg-cobalt-600 text-white shadow-xs' : 'text-ink-soft hover:bg-cobalt-50'}`}>{l}</button>
          ))}
        </div>
      </div>

      {inputMode === 'file' ? (
        <div className="mt-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-cobalt-500 bg-cobalt-50 px-4 py-6 text-center transition-colors hover:bg-cobalt-100 focus-within:ring-2 focus-within:ring-cobalt-600 focus-within:ring-offset-2">
            <span className="text-sm font-semibold text-ink">{busy ? <><Spinner /> Checking resume…</> : 'Choose your resume file'}</span>
            <span className="mt-1 text-xs text-ink-muted">DOCX, PDF, TXT, or TEX. Your file is processed in memory.</span>
            <input type="file" accept=".docx,.pdf,.txt,.tex" disabled={busy} className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; checkFile(f); }} />
          </label>
        </div>
      ) : (
        <form onSubmit={checkPasted} className="mt-4 space-y-2">
          <textarea className="input min-h-[160px] font-[inherit]" placeholder="Paste the full text of your existing resume here…" value={resumeText} onChange={(e) => setResumeText(e.target.value)} />
          <div className="flex items-center justify-between">
            <span className="text-xs text-ink-muted">{resumeText.length.toLocaleString()} characters</span>
            <button className="btn-secondary btn-sm" disabled={busy}>{busy ? <><Spinner /> Checking…</> : 'Check ATS'}</button>
          </div>
        </form>
      )}

      {error && <div className="mt-3"><Alert tone="error">{error}</Alert></div>}

      {ats && (
        <div className="mt-5 space-y-4 border-t border-emerald-200/70 pt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-cobalt-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">ATS Readability</p>
              <p className="mt-1 text-2xl font-bold text-cobalt-700">{ats.formatScore}% <span className="text-sm font-normal text-ink-soft">({ats.passedCount}/{ats.totalChecks} checks passed)</span></p>
            </div>
            {ats.jobMatch ? (
              <div className="rounded-xl border border-line bg-cobalt-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Job Requirement Match</p>
                <p className="mt-1 text-2xl font-bold text-cobalt-700">{ats.jobMatch.matchScore}% <span className="text-sm font-normal text-ink-soft">({ats.jobMatch.supportedCount} matched · {ats.jobMatch.missingCount} missing)</span></p>
              </div>
            ) : (
              <div className="rounded-xl border border-line bg-cobalt-50 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Parsed Sections</p>
                <p className="mt-1 text-sm text-ink-soft">
                  {report.counts?.education || 0} education · {report.counts?.experience || 0} experience · {report.counts?.projects || 0} projects · {report.counts?.skills || 0} skills
                </p>
              </div>
            )}
          </div>

          <ul className="space-y-2">
            {ats.checks.map((c) => (
              <li key={c.id} className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200/70 bg-white/70 px-3.5 py-2.5 text-sm">
                <div>
                  <p className="font-medium text-ink">{c.label}</p>
                  <p className="text-xs text-ink-soft">{c.detail}</p>
                </div>
                <Status value={c.passed ? 'meets' : 'needs_confirmation'}>{c.passed ? 'Passed' : 'Improve'}</Status>
              </li>
            ))}
          </ul>

          {ats.jobMatch && (
            <div className="space-y-2">
              {ats.jobMatch.missingTerms.length > 0 && (
                <Alert tone="warn" title="Missing keywords from this job posting">
                  {ats.jobMatch.missingTerms.join(', ')}
                </Alert>
              )}
              <details className="rounded-xl border border-emerald-200/70 bg-white/65 p-3 text-sm">
                <summary className="cursor-pointer font-medium">View requirement-by-requirement match ({ats.jobMatch.total})</summary>
                <ul className="mt-2 space-y-1.5">
                  {ats.jobMatch.items.map((it) => (
                    <li key={it.id} className="flex items-start justify-between gap-2 border-t border-emerald-100 pt-1.5">
                      <span>{it.label}</span>
                      <Status value={it.status} />
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          )}

          {(() => {
            const rec = recommendCoursesAndProjects(report.profile, job, ats.jobMatch?.items?.map((i) => ({ requirementId: i.id, status: i.status })));
            if (!rec.items.length) return null;
            return (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/45 p-3.5 text-sm">
                <p className="font-semibold text-ink">{rec.isFresher ? 'Fresher / New-to-role guidance: recommended courses & projects' : 'Recommended courses & projects to strengthen your match'}</p>
                <ul className="mt-2 space-y-2">
                  {rec.items.map((it) => (
                    <li key={it.skill} className="rounded-lg border border-emerald-200/70 bg-white/80 px-3 py-2 text-xs">
                      <span className="font-semibold capitalize text-cobalt-700">{it.skill}:</span> {it.course} · <strong>Project:</strong> {it.project}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="button" className="btn-primary" onClick={handleUpdateClick} disabled={saving}>
              {saving ? <><Spinner /> Saving resume…</> : (job ? 'Update & tailor this resume →' : 'Save to my profile & update →')}
            </button>
            <span className="text-xs text-ink-muted">Saves your parsed resume to your profile so you can edit bullets and export clean LaTeX (.tex).</span>
          </div>
        </div>
      )}
    </section>
  );
}
