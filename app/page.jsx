'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, storeGet, storeSet, PENDING_JOB_KEY } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner } from '@/components/ui';
import JobSummary, { sourceLabel } from '@/components/JobSummary';
import ResumeAtsChecker from '@/components/ResumeAtsChecker';

const INPUT_KEY = 'rd_start_input';

export default function StartPage() {
  const router = useRouter();
  const { user, config, openLogin } = useSession();
  const [mode, setMode] = useState('url');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadedResume, setUploadedResume] = useState(null);
  const [hasSavedProfile, setHasSavedProfile] = useState(false);
  const textRef = useRef(null);

  useEffect(() => {
    if (!user) { setHasSavedProfile(false); return; }
    api('/api/profile').then((r) => {
      const p = r.ok ? r.data?.data : null;
      const filled = Boolean(p?.contact?.name && ((p?.education?.length || 0) > 0 || (p?.projects?.length || 0) > 0 || (p?.experience?.length || 0) > 0));
      setHasSavedProfile(filled);
    });
  }, [user]);

  // Preserve what the visitor typed and their last analysis across reloads and sign-in.
  useEffect(() => {
    const saved = storeGet(INPUT_KEY);
    if (saved) { setMode(saved.mode || 'url'); setUrl(saved.url || ''); setText(saved.text || ''); }
    const pending = storeGet(PENDING_JOB_KEY);
    if (pending?.job) setResult({ kind: 'job', job: pending.job });
  }, []);
  useEffect(() => { storeSet(INPUT_KEY, { mode, url, text }); }, [mode, url, text]);

  async function analyze(payload) {
    if (busy) return;
    setBusy(true); setError(null); setResult(null);
    const r = await api('/api/jobs/analyze', { method: 'POST', body: payload });
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setResult(r.data);
    if (r.data.kind === 'job') storeSet(PENDING_JOB_KEY, { job: r.data.job, at: Date.now() });
  }

  function onSubmit(e) {
    e.preventDefault();
    if (mode === 'url') {
      if (!url.trim()) { setError('Paste a job link first.'); return; }
      analyze({ url: url.trim() });
    } else {
      if (text.trim().length < 80) { setError('Paste the full job description, including requirements.'); return; }
      analyze({ text });
    }
  }

  function switchToPaste() {
    setMode('paste'); setResult(null); setError(null);
    setTimeout(() => textRef.current?.focus(), 0);
  }

  async function saveAndOpenApplication(job) {
    setSaving(true);
    const r = await api('/api/applications', { method: 'POST', body: { description: job.description, sourceType: job.sourceType, sourceUrl: job.sourceUrl, finalUrl: job.finalUrl, meta: { company: job.company, title: job.title, location: job.location, employmentType: job.employmentType } } });
    setSaving(false);
    if (!r.ok) { setError(r.error); return; }
    storeSet(PENDING_JOB_KEY, null);
    router.push(`/applications/${r.data.id}`);
  }

  async function tailor() {
    const job = result.job;
    storeSet(PENDING_JOB_KEY, { job, at: Date.now() });
    if (!uploadedResume && !hasSavedProfile) {
      if (!user) {
        openLogin(() => { router.push('/profile?next=/continue'); });
        return;
      }
      router.push('/profile?next=/continue');
      return;
    }
    const saveUploadedAndOpen = async () => {
      if (uploadedResume?.profile) {
        const cur = await api('/api/profile');
        if (!cur.ok) { setError(cur.error); return; }
        const saved = await api('/api/profile', {
          method: 'PUT',
          body: { data: uploadedResume.profile, revision: cur.data.revision },
        });
        if (!saved.ok) { setError(saved.error); return; }
      }
      await saveAndOpenApplication(job);
    };
    if (!user) {
      openLogin(saveUploadedAndOpen);
      return;
    }
    await saveUploadedAndOpen();
  }

  const job = result?.kind === 'job' ? result.job : null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="rounded-2xl bg-[#0c3025] bg-[radial-gradient(ellipse_at_top_right,#205c46,transparent_65%)] px-6 py-9 text-white sm:px-10 sm:py-12">
        <h1 className="font-serif text-4xl leading-tight tracking-tight sm:text-6xl">Tailor your resume</h1>
        <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-emerald-50/90 sm:text-base">Check your resume for ATS readability, match it to a job posting, and download a tailored copy.</p>
      </div>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-2">
        <ResumeAtsChecker job={job} onUpdateTailor={saveAndOpenApplication} onParsed={setUploadedResume} />

        <form onSubmit={onSubmit} className="card p-5 sm:p-6" aria-busy={busy}>
          <h2 className="text-xl font-bold tracking-tight">Add a job posting</h2>
          <p className="mb-4 mt-1 text-sm leading-relaxed text-ink-soft">Use a posting to compare its requirements with your resume.</p>
          <div role="tablist" aria-label="Job input" className="mb-4 inline-flex rounded-xl border border-line bg-cobalt-50 p-1 text-sm">
            {[['url', 'Job link'], ['paste', 'Paste description']].map(([m, l]) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }}
                className={`rounded-lg px-3.5 py-1.5 font-medium transition-colors ${mode === m ? 'bg-cobalt-600 text-white shadow-xs' : 'text-ink-soft hover:bg-cobalt-50'}`}>{l}</button>
            ))}
          </div>
          {mode === 'url' ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="job-url" className="sr-only">Job posting or careers page URL</label>
              <input id="job-url" className="input" type="url" inputMode="url" autoComplete="url" placeholder="https://company.com/careers/backend-intern" value={url} onChange={(e) => setUrl(e.target.value)} />
              <button className="btn-primary" disabled={busy}>{busy ? <><Spinner label="Analyzing" /> Analyzing…</> : 'Analyze job'}</button>
            </div>
          ) : (
            <div>
              <label htmlFor="job-text" className="label">Job description or hiring post</label>
              <textarea id="job-text" ref={textRef} className="input min-h-[200px] font-[inherit]" placeholder="Paste everything from the post: role, requirements, eligibility…" value={text} onChange={(e) => setText(e.target.value)} />
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-ink-muted">{text.length.toLocaleString()} characters</span>
                <button className="btn-primary" disabled={busy}>{busy ? <><Spinner label="Analyzing" /> Analyzing…</> : 'Analyze job'}</button>
              </div>
            </div>
          )}
          {mode === 'url' && <p className="mt-2 text-xs text-ink-muted">Works with a single job posting or a careers page. Got the job from an Instagram or LinkedIn post? <button type="button" className="font-medium text-cobalt-700 underline" onClick={switchToPaste}>Paste the text instead</button>.</p>}
        </form>
      </div>

      <div className="mt-5 space-y-4" aria-live="polite">
        {error && <Alert tone="error">{error}</Alert>}

        {result?.kind === 'fallback' && (
          <Alert tone="warn" title={result.message} action={<button className="btn-primary btn-sm" onClick={switchToPaste}>Paste original hiring post</button>}>
            {['form', 'insufficient', 'closed'].includes(result.reason) ? 'We don’t guess requirements from a title or an application form. ' : ''}Paste the original post or description and we’ll analyze that instead. Anything you typed is kept.
          </Alert>
        )}

        {result?.kind === 'roles' && (
          <div className="card p-4 sm:p-5">
            <h2 className="h-section">Which role are you applying for?</h2>
            <p className="mt-0.5 text-sm text-ink-muted">{result.message}</p>
            <ul className="mt-3 divide-y divide-line rounded-md border border-line">
              {result.roles.map((r) => (
                <li key={r.url}>
                  <button className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-slate-50 disabled:opacity-60" disabled={busy} onClick={() => { setUrl(r.url); analyze({ url: r.url }); }}>
                    <span><span className="font-medium">{r.title}</span>{r.location && <span className="ml-2 text-sm text-ink-muted">{r.location}</span>}</span>
                    <span aria-hidden className="text-cobalt-700">Analyze →</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {job && (
          <div className="card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink-muted">{job.company || 'Company not stated'}</p>
                <h2 className="text-xl font-semibold">{job.title || 'Role title not stated'}</h2>
                <p className="mt-0.5 text-sm text-ink-muted">{[job.location, job.employmentType].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="rounded border border-line px-2 py-1 text-xs text-ink-muted">{job.provider === 'demo' ? 'Rule-based analysis (demo)' : `AI analysis${job.model ? ` · ${job.model}` : ''}`}</span>
            </div>
            <p className="mt-3 text-[13px] text-ink-muted">Source: {sourceLabel(job)}{job.sourceUrl && <> · <a className="underline" href={job.sourceUrl} target="_blank" rel="noreferrer noopener">open original</a></>}</p>
            {job.notes?.map((n) => <p key={n} className="mt-1 text-[13px] text-amber-800">{n}</p>)}
            <div className="mt-4"><JobSummary job={job} /></div>
            <div className="sticky bottom-3 mt-5 flex flex-col gap-3 rounded-xl border border-emerald-200/80 bg-white/90 px-4 py-3 shadow-md shadow-emerald-600/5 backdrop-blur-md sm:flex-row sm:items-center">
              <button className="btn-primary w-full sm:w-auto" onClick={tailor} disabled={saving}>
                {saving ? <><Spinner /> Saving…</> : (!uploadedResume && !hasSavedProfile ? 'Fill profile or upload resume to continue →' : 'Generate & preview updated resume →')}
              </button>
              {!uploadedResume && !hasSavedProfile && (
                <span className="text-xs text-ink-muted">No resume uploaded yet — upload one in Step 1 or fill your profile first.</span>
              )}
              {(uploadedResume || hasSavedProfile) && !user && user !== undefined && (
                <span className="text-xs text-ink-muted">You’ll sign in with your email to preview and download your updated PDF / Word resume.</span>
              )}
            </div>
          </div>
        )}

        {!result && !busy && (
          <div className="mt-2 grid gap-5 text-sm text-ink-soft sm:grid-cols-3">
            {[
              ['01', 'See what they want', 'Eligibility, must-haves and nice-to-haves, quoted from the posting.'],
              ['02', 'Match your real work', 'Each requirement is checked against your projects and internships. Gaps stay gaps.'],
              ['03', 'Export and keep it', 'A clean LaTeX (.tex) & PDF resume, saved with the exact job you applied to.'],
            ].map(([num, t, d]) => (
              <div key={t} className="box-parallelogram">
                <div>
                  <span className="inline-block rounded-md bg-emerald-100/90 px-2 py-0.5 text-xs font-bold text-emerald-800">{num}</span>
                  <p className="mt-2.5 font-semibold text-ink">{t}</p>
                  <p className="mt-1 leading-relaxed">{d}</p>
                </div>
              </div>
            ))}
          </div>
        )}
        {config?.aiMode === 'demo' && !result && <p className="text-center text-xs text-ink-muted">Try it with any job description — demo mode uses rules, not AI.</p>}
      </div>
    </div>
  );
}
