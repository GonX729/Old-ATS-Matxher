'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner, Status, Section } from '@/components/ui';
import ResumePreview from '@/components/ResumePreview';
import JobSummary, { sourceLabel } from '@/components/JobSummary';
import { buildResumeWordDoc } from '@/lib/resume/word';
import { recommendCoursesAndProjects } from '@/lib/analysis/recommendations';

const fmt = (d) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const SECTION_NAMES = { education: 'Education', experience: 'Experience', projects: 'Projects', skills: 'Technical Skills', certifications: 'Certifications', achievements: 'Achievements' };

function move(list, i, d) { const a = [...list]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; }

export default function Workspace() {
  const { id } = useParams();
  const { user } = useSession();
  const router = useRouter();
  const [app, setApp] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [busy, setBusy] = useState(null); // 'generate' | 'review' | 'answer' | 'check' | 'export'
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('review');
  const [check, setCheck] = useState(null);
  const [lastExport, setLastExport] = useState(null);
  const history = useRef({});
  const reviewQueue = useRef(Promise.resolve());

  const load = useCallback(async () => {
    const r = await api(`/api/applications/${id}`);
    if (r.status === 401) { router.replace(`/signin?next=/applications/${id}`); return; }
    if (!r.ok) { setLoadError(r.error); return; }
    setApp(r.data);
  }, [id, router]);
  useEffect(() => { if (user) load(); else if (user === null) router.replace(`/signin?next=/applications/${id}`); }, [user, load, id, router]);

  async function generate() {
    if (busy) return;
    setBusy('generate'); setError(null);
    const r = await api(`/api/applications/${id}/generate`, { method: 'POST' });
    setBusy(null);
    if (!r.ok) { setError(r.error); return; }
    setApp(r.data); setCheck(null);
  }

  // Review updates are serialized so the optimistic-concurrency revision stays in sync.
  function review(patch) {
    reviewQueue.current = reviewQueue.current.then(async () => {
      setBusy('review'); setError(null);
      const cur = await new Promise((res) => setApp((a) => { res(a); return a; }));
      const r = await api(`/api/applications/${id}/review`, { method: 'PATCH', body: { draftRev: cur.draftRev, ...patch } });
      setBusy(null);
      if (!r.ok) { setError(r.status === 409 ? 'This draft changed elsewhere — reloaded the latest version.' : r.error); await load(); return; }
      setApp((a) => ({ ...a, draftRev: r.data.draftRev, draft: r.data.draft, preview: r.data.preview }));
      setCheck(null);
    });
    return reviewQueue.current;
  }

  function setSuggestion(s, changes) {
    (history.current[s.id] ||= []).push({ state: s.state, editedText: s.editedText, locked: s.locked });
    const next = { state: s.state, editedText: s.editedText, locked: s.locked, ...changes };
    setApp((a) => ({ ...a, draft: { ...a.draft, suggestions: a.draft.suggestions.map((x) => (x.id === s.id ? { ...x, ...next } : x)) } }));
    return review({ suggestions: [{ id: s.id, ...next }] });
  }
  function undo(s) {
    const prev = history.current[s.id]?.pop();
    if (!prev) return;
    setApp((a) => ({ ...a, draft: { ...a.draft, suggestions: a.draft.suggestions.map((x) => (x.id === s.id ? { ...x, ...prev } : x)) } }));
    review({ suggestions: [{ id: s.id, ...prev }] });
  }
  function setSelection(changes) {
    const sel = { ...app.draft.selection, ...changes };
    setApp((a) => ({ ...a, draft: { ...a.draft, selection: sel } }));
    review({ selection: { sectionOrder: sel.sectionOrder, entryOrder: sel.entryOrder, excluded: sel.excluded, bulletOrder: sel.bulletOrder, hiddenBullets: sel.hiddenBullets } });
  }

  async function answer(q, text, saveToProfile, entryId) {
    if (busy) return false;
    setBusy('answer'); setError(null);
    const r = await api(`/api/applications/${id}/answer`, { method: 'POST', body: { draftRev: app.draftRev, questionId: q.id, answer: text, saveToProfile, entryId } });
    setBusy(null);
    if (!r.ok) { setError(r.error); return false; }
    await load();
    return true;
  }

  async function runCheck() {
    if (busy) return;
    setBusy('check'); setError(null);
    const r = await api(`/api/applications/${id}/check`, { method: 'POST' });
    setBusy(null);
    if (!r.ok) { setError(r.error); return; }
    setCheck(r.data);
  }
  async function exportPdf() {
    if (busy) return;
    setBusy('export'); setError(null);
    const r = await api(`/api/applications/${id}/export`, { method: 'POST' });
    setBusy(null);
    if (!r.ok) { setError(r.error); return; }
    setLastExport(r.data);
    await load();
  }

  const lookups = useMemo(() => {
    if (!app) return null;
    const reqById = new Map(app.job.requirements.map((r) => [r.id, r]));
    const entryTitle = new Map();
    for (const e of [...(app.entries?.experience || []), ...(app.entries?.projects || [])]) {
      entryTitle.set(e.id, e.title);
      for (const b of e.bullets) entryTitle.set(b.id, e.title);
    }
    return { reqById, entryTitle };
  }, [app]);

  if (loadError) return <Alert tone="error" title="Couldn’t open this application">{loadError} <Link className="underline" href="/applications">Back to applications</Link></Alert>;
  if (!app) return <p className="text-ink-soft"><Spinner /> Loading application…</p>;

  const d = app.draft;
  const conflicts = d?.eligibility?.filter((e) => e.status === 'conflict') || [];
  const pending = d?.suggestions.filter((s) => s.state === 'pending') || [];
  const openQs = d?.questions.filter((q) => q.status === 'open') || [];
  const blocked = conflicts.length > 0 && !d.eligibilityAcknowledged;

  const header = (
    <div className="no-print mb-4">
      <Link href="/applications" className="text-sm text-cobalt-700 hover:underline">← Applications</Link>
      <div className="mt-1 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-ink-muted">{app.job.company || 'Company not stated'}</p>
          <h1 className="text-2xl font-bold tracking-tight">{app.job.title || 'Untitled role'}</h1>
          <p className="text-xs text-ink-muted">Source: {sourceLabel(app.job)} · snapshot saved {fmt(app.job.savedAt)}{app.job.sourceUrl && <> · <a className="underline" href={app.job.sourceUrl} target="_blank" rel="noreferrer noopener">original posting ↗</a></>}</p>
        </div>
        <Status value={app.status} />
      </div>
    </div>
  );

  if (!app.hasProfile) {
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <Section title="Next: add your experience" description="Instanhire only uses facts from your profile. Import your current resume or add a few projects — you’ll come straight back here.">
          <Link className="btn-primary" href={`/profile?next=/applications/${id}`}>Create my profile</Link>
        </Section>
        <div className="mt-4"><Section title="What this job asks for"><JobSummary job={app.job} /></Section></div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="mx-auto max-w-3xl">
        {header}
        <Section title="Ready to tailor" description="We’ll check each requirement against your profile, pick your most relevant projects, and suggest clearer bullets. Nothing changes until you accept it.">
          {error && <div className="mb-3"><Alert tone="error">{error}</Alert></div>}
          <button className="btn-primary" onClick={generate} disabled={!!busy}>{busy === 'generate' ? <><Spinner /> Matching your profile…</> : 'Generate tailored draft'}</button>
        </Section>
        <div className="mt-4"><Section title="What this job asks for"><JobSummary job={app.job} /></Section></div>
      </div>
    );
  }

  const { reqById, entryTitle } = lookups;
  const grouped = ['supported', 'needs_confirmation', 'no_evidence'].map((st) => ({ st, items: d.matches.filter((m) => m.status === st) }));

  const reviewPanel = (
    <div className="space-y-4">
      {app.stale && (
        <Alert tone="warn" title="Your profile changed after this draft was made" action={<button className="btn-secondary btn-sm" onClick={generate} disabled={!!busy}>{busy === 'generate' ? <><Spinner /> Regenerating…</> : 'Regenerate with latest profile'}</button>}>
          Accepted, edited and locked bullets are kept. Exported versions never change.
        </Alert>
      )}
      {d.notices?.map((n) => <Alert key={n} tone="info">{n}</Alert>)}

      {d.eligibility.length > 0 && (
        <Section id="eligibility" title="Eligibility" description={conflicts.length ? 'The posting states a condition your profile contradicts. You decide whether to apply.' : 'Explicit conditions from the posting.'}>
          <ul className="space-y-2">
            {[...d.eligibility].sort((a, b) => (a.status === 'conflict' ? -1 : b.status === 'conflict' ? 1 : 0)).map((e) => {
              const r = reqById.get(e.requirementId);
              return (
                <li key={e.requirementId} className={`rounded-md border px-3 py-2 ${e.status === 'conflict' ? 'border-red-300 bg-red-50' : 'border-line'}`}>
                  <div className="flex items-start justify-between gap-2"><span className="font-medium">{r?.label}</span><Status value={e.status} /></div>
                  <blockquote className="mt-1 text-[13px] text-ink-muted">“{r?.quote}”</blockquote>
                  <p className="mt-1 text-sm">{e.explanation}</p>
                </li>
              );
            })}
          </ul>
          {conflicts.length > 0 && (
            <label className="mt-3 flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4" checked={!!d.eligibilityAcknowledged} onChange={(e) => { const v = e.target.checked; setApp((a) => ({ ...a, draft: { ...a.draft, eligibilityAcknowledged: v } })); review({ eligibilityAcknowledged: v }); }} />
              <span>I’ve read the conflict and want to continue preparing this resume anyway.</span>
            </label>
          )}
        </Section>
      )}

      {openQs.length > 0 && (
        <Section id="questions" title={`Quick question${openQs.length > 1 ? 's' : ''} (optional)`} description="Your answer becomes a bullet you can review. Skip anything that doesn’t apply — we won’t claim it.">
          <div className="space-y-4">{openQs.map((q) => <Question key={q.id} q={q} app={app} busy={busy} onAnswer={answer} onSkip={() => review({ questions: [{ id: q.id, status: 'skipped' }] })} />)}</div>
        </Section>
      )}

      <Section id="suggestions" title="Suggested changes" description={d.suggestions.length ? `${pending.length} of ${d.suggestions.length} not reviewed yet. Only accepted changes go into the resume.` : 'No rewrites suggested. Your bullets are used as written.'}>
        <div className="space-y-3">
          {d.suggestions.map((s) => <SuggestionCard key={s.id} s={s} entryTitle={entryTitle.get(s.targetEntryId)} reqs={s.requirementIds.map((r) => reqById.get(r)?.label).filter(Boolean)} canUndo={!!history.current[s.id]?.length} onChange={(c) => setSuggestion(s, c)} onUndo={() => undo(s)} disabled={busy === 'review'} />)}
        </div>
        {d.provider === 'demo' && <p className="mt-3 text-xs text-ink-muted">Demo mode: suggestions come from rules (wording alignment and your answers), not AI.</p>}
      </Section>

      <Section id="coverage" title="Requirements and your evidence">
        <div className="space-y-4">
          {grouped.map(({ st, items }) => items.length > 0 && (
            <div key={st}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Status value={st} /> <span className="text-ink-muted">{items.length}</span></h3>
              <ul className="space-y-2">
                {items.map((m) => {
                  const r = reqById.get(m.requirementId);
                  return (
                    <li key={m.requirementId} className="rounded-md border border-line px-3 py-2 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-medium">{r?.label}</span><span className="text-xs text-ink-muted">{r?.category === 'preferred' ? 'Preferred' : r?.category === 'responsibility' ? 'Responsibility' : 'Required'}</span></div>
                      <p className="mt-0.5 text-ink-soft">{m.explanation}</p>
                      {m.evidenceIds.length > 0 && <p className="mt-1 text-xs text-ink-muted">Evidence: {[...new Set(m.evidenceIds.map((e) => entryTitle.get(e) || 'Skills list'))].join(' · ')}</p>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section id="recommendations" title="Recommended courses & projects" description="Build these to close skill gaps for this role (especially helpful for freshers).">
        {(() => {
          const rec = recommendCoursesAndProjects({ experience: app.entries?.experience || [] }, app.jobAnalysis, app.eligibility);
          if (!rec.items.length) return <p className="text-sm text-ink-soft">Your profile already covers the core skills for this role.</p>;
          return (
            <ul className="space-y-2.5 text-sm">
              {rec.items.map((it) => (
                <li key={it.skill} className="rounded-xl border border-emerald-200/75 bg-white/75 p-3">
                  <p className="font-semibold capitalize text-cobalt-700">{it.skill}</p>
                  <p className="mt-1 text-xs text-ink-soft"><strong className="text-ink">Course:</strong> {it.course}</p>
                  <p className="mt-0.5 text-xs text-ink-soft"><strong className="text-ink">Project:</strong> {it.project}</p>
                </li>
              ))}
            </ul>
          );
        })()}
      </Section>

      <Section id="content" title="What goes on the resume" description="Pick and order entries. Your master profile isn’t changed.">
        <Selection app={app} onChange={setSelection} disabled={busy === 'review'} />
      </Section>

      <Section id="export" title="Check and export">
        <div className="space-y-3" aria-live="polite">
          {pending.length > 0 && <p className="text-sm text-amber-900">{pending.length} suggestion{pending.length > 1 ? 's are' : ' is'} not reviewed and won’t be included.</p>}
          {blocked && <Alert tone="warn">Confirm the eligibility conflict above before exporting.</Alert>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={blocked} onClick={() => window.print()}>Download / Print PDF</button>
            <button type="button" className="btn-secondary" disabled={blocked} onClick={() => {
              const html = buildResumeWordDoc(app.preview);
              const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(blob);
              a.download = `${(app.job.title || 'resume').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.doc`;
              a.click();
              URL.revokeObjectURL(a.href);
            }}>Download Word (.doc)</button>
            <a className={`btn-secondary ${blocked ? 'pointer-events-none opacity-60' : ''}`} aria-disabled={blocked || undefined} href={blocked ? undefined : `/api/applications/${id}/tex`}>Download LaTeX (.tex)</a>
            <button className="btn-ghost btn-sm" onClick={runCheck} disabled={!!busy}>{busy === 'check' ? <><Spinner /> Checking…</> : 'Check PDF text'}</button>
            <button className="btn-ghost btn-sm" onClick={exportPdf} disabled={!!busy || blocked}>{busy === 'export' ? <><Spinner /> Building PDF…</> : 'Compile LaTeX PDF'}</button>
          </div>
          {check && <CheckResult check={check.check} text={check.text} />}
          {lastExport && <Alert tone="success">{lastExport.reused ? `Nothing changed since version ${lastExport.versionNo} — that version is ready below.` : `Version ${lastExport.versionNo} saved.`}{lastExport.check && ` ${lastExport.check.label}.`}</Alert>}
          {app.versions.length > 0 && (
            <ul className="divide-y divide-line rounded-md border border-line">
              {app.versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span><strong>Version {v.versionNo}</strong> <span className="text-ink-muted">· {fmt(v.createdAt)} · {v.check?.passed ? 'PDF text check passed' : 'PDF text check found issues'}{v.check?.pages > 1 ? ` · ${v.check.pages} pages` : ''}</span></span>
                  <span className="flex gap-1">
                    <a className="btn-secondary btn-sm" href={`/api/versions/${v.id}/pdf`} data-testid={`download-pdf-${v.versionNo}`}>PDF</a>
                    <a className="btn-ghost btn-sm" href={`/api/versions/${v.id}/tex`}>.tex</a>
                    <a className="btn-ghost btn-sm" href={`/api/versions/${v.id}/txt`}>Text</a>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Section>

      <details className="card p-4"><summary className="cursor-pointer font-semibold">Job snapshot used for this resume</summary>
        <p className="mt-2 text-xs text-ink-muted">Saved {fmt(app.job.savedAt)}. Kept even if the original link disappears.</p>
        <pre className="mt-2 max-h-[400px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-emerald-200/70 bg-white/60 p-3 font-sans text-[13px]">{app.job.description}</pre>
      </details>
      <div className="text-right"><button className="btn-ghost btn-sm" onClick={generate} disabled={!!busy}>{busy === 'generate' ? <><Spinner /> Regenerating…</> : 'Regenerate suggestions'}</button></div>
    </div>
  );

  return (
    <div>
      {header}
      {error && <div className="mb-3"><Alert tone="error">{error}</Alert></div>}
      <div role="tablist" aria-label="Workspace view" className="no-print sticky top-[97px] z-10 mb-3 grid grid-cols-2 rounded-lg border border-emerald-200/80 bg-white/80 p-0.5 text-sm backdrop-blur-md lg:hidden">
        {[['review', `Review${pending.length ? ` (${pending.length})` : ''}`], ['preview', 'Preview']].map(([t, l]) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded py-2 font-medium ${tab === t ? 'bg-cobalt-600 text-white' : 'text-ink-soft'}`}>{l}</button>
        ))}
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6">
        <div className={`no-print ${tab === 'review' ? '' : 'hidden lg:block'}`}>{reviewPanel}</div>
        <div className={tab === 'preview' ? '' : 'hidden lg:block'}>
          <div className="lg:sticky lg:top-20">
            <p className="no-print mb-2 text-xs text-ink-muted">Live preview of your updated resume. Download as PDF, editable Word (.doc), or LaTeX (.tex).</p>
            <div id="resume-print-area" className="overflow-x-auto lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"><ResumePreview doc={app.preview} /></div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SuggestionCard({ s, entryTitle, reqs, onChange, onUndo, canUndo, disabled }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(s.editedText ?? s.proposedText);
  const shown = s.editedText ?? s.proposedText;
  return (
    <div className={`rounded-md border p-3 ${s.state === 'rejected' ? 'border-line bg-slate-50' : 'border-line bg-white'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-ink-muted">{entryTitle || 'Entry'}{s.type === 'new_bullet' ? ' · new bullet' : ''}</span>
        <span className="flex gap-1"><Status value={s.state} />{s.editedText != null && <Status value="pending">Edited</Status>}{s.locked && <Status value="exported">Locked</Status>}</span>
      </div>
      {s.originalText && <p className="mt-2 text-sm text-ink-muted"><span className="font-medium">Original:</span> {s.originalText}</p>}
      {editing ? (
        <div className="mt-2">
          <label className="sr-only" htmlFor={`edit-${s.id}`}>Edit suggestion</label>
          <textarea id={`edit-${s.id}`} className="input min-h-[72px]" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="mt-2 flex gap-2">
            <button className="btn-primary btn-sm" disabled={!text.trim() || disabled} onClick={() => { onChange({ state: 'accepted', editedText: text.trim() }); setEditing(false); }}>Save and accept</button>
            <button className="btn-ghost btn-sm" onClick={() => { setText(shown); setEditing(false); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <p className={`mt-1 text-[15px] ${s.state === 'rejected' ? 'text-ink-muted line-through' : 'text-ink'}`}><span className="font-medium">{s.originalText ? 'Suggested: ' : ''}</span>{shown}</p>
      )}
      <p className="mt-1 text-xs text-ink-muted">{s.reason}{reqs.length > 0 && ` Helps with: ${reqs.join(', ')}.`}</p>
      {!editing && (
        <div className="mt-2 flex flex-wrap gap-1">
          <button className="btn-secondary btn-sm" disabled={disabled || s.state === 'accepted'} onClick={() => onChange({ state: 'accepted' })}>Accept</button>
          <button className="btn-secondary btn-sm" disabled={disabled} onClick={() => { setText(shown); setEditing(true); }}>Edit</button>
          <button className="btn-secondary btn-sm" disabled={disabled || s.state === 'rejected'} onClick={() => onChange({ state: 'rejected' })}>Reject</button>
          <button className="btn-ghost btn-sm" disabled={disabled} aria-pressed={s.locked} onClick={() => onChange({ locked: !s.locked })} title="Locked items are kept exactly as they are when you regenerate">{s.locked ? 'Unlock' : 'Lock'}</button>
          {canUndo && <button className="btn-ghost btn-sm" disabled={disabled} onClick={onUndo}>Undo</button>}
        </div>
      )}
    </div>
  );
}

function Question({ q, app, busy, onAnswer, onSkip }) {
  const entries = [...(app.entries?.projects || []), ...(app.entries?.experience || [])];
  const [text, setText] = useState('');
  const [entryId, setEntryId] = useState(q.entryId || entries[0]?.id || '');
  const [save, setSave] = useState(true);
  return (
    <form className="rounded-md border border-line p-3" onSubmit={async (e) => { e.preventDefault(); if (await onAnswer(q, text, save, entryId)) setText(''); }}>
      <label htmlFor={`a-${q.id}`} className="block text-sm font-medium">{q.question}</label>
      <textarea id={`a-${q.id}`} className="input mt-2 min-h-[72px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Describe only what you personally did." />
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor={`e-${q.id}`} className="label">This belongs to</label>
          <select id={`e-${q.id}`} className="input" value={entryId} onChange={(e) => setEntryId(e.target.value)}>
            {entries.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        </div>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="h-4 w-4" checked={save} onChange={(e) => setSave(e.target.checked)} /> Also save to my master profile</label>
      </div>
      <div className="mt-2 flex gap-2">
        <button className="btn-primary btn-sm" disabled={!!busy || text.trim().length < 3}>{busy === 'answer' ? <><Spinner /> Saving…</> : 'Use my answer'}</button>
        <button type="button" className="btn-ghost btn-sm" disabled={!!busy} onClick={onSkip}>Skip</button>
      </div>
    </form>
  );
}

function Selection({ app, onChange, disabled }) {
  const sel = app.draft.selection;
  const excluded = new Set(sel.excluded);
  const lists = [
    ['projects', app.entries.projects],
    ['experience', app.entries.experience],
  ];
  const ordered = (key, items) => {
    const o = sel.entryOrder?.[key] || items.map((x) => x.id);
    return [...items].sort((a, b) => (o.indexOf(a.id) + 1 || 999) - (o.indexOf(b.id) + 1 || 999));
  };
  return (
    <div className="space-y-4 text-sm">
      <div>
        <p className="label">Section order</p>
        <ol className="divide-y divide-line rounded-md border border-line">
          {sel.sectionOrder.map((k, i) => (
            <li key={k} className="flex items-center justify-between px-3 py-1.5">
              <span>{SECTION_NAMES[k]}</span>
              <span className="flex gap-1">
                <button className="btn-ghost btn-sm" disabled={disabled || i === 0} aria-label={`Move ${SECTION_NAMES[k]} up`} onClick={() => onChange({ sectionOrder: move(sel.sectionOrder, i, -1) })}>↑</button>
                <button className="btn-ghost btn-sm" disabled={disabled || i === sel.sectionOrder.length - 1} aria-label={`Move ${SECTION_NAMES[k]} down`} onClick={() => onChange({ sectionOrder: move(sel.sectionOrder, i, 1) })}>↓</button>
              </span>
            </li>
          ))}
        </ol>
      </div>
      {lists.map(([key, items]) => items.length > 0 && (
        <div key={key}>
          <p className="label">{SECTION_NAMES[key]}</p>
          <ul className="divide-y divide-line rounded-md border border-line">
            {ordered(key, items).map((e, i, arr) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-1.5">
                <input id={`inc-${e.id}`} type="checkbox" className="h-4 w-4" disabled={disabled} checked={!excluded.has(e.id)}
                  onChange={(ev) => onChange({ excluded: ev.target.checked ? sel.excluded.filter((x) => x !== e.id) : [...sel.excluded, e.id] })} />
                <label htmlFor={`inc-${e.id}`} className={`min-w-0 flex-1 truncate ${excluded.has(e.id) ? 'text-ink-muted' : ''}`}>{e.title}</label>
                <button className="btn-ghost btn-sm" disabled={disabled || i === 0} aria-label={`Move ${e.title} up`} onClick={() => onChange({ entryOrder: { ...sel.entryOrder, [key]: move(arr.map((x) => x.id), i, -1) } })}>↑</button>
                <button className="btn-ghost btn-sm" disabled={disabled || i === arr.length - 1} aria-label={`Move ${e.title} down`} onClick={() => onChange({ entryOrder: { ...sel.entryOrder, [key]: move(arr.map((x) => x.id), i, 1) } })}>↓</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function CheckResult({ check, text }) {
  return (
    <div className="space-y-2">
      <Alert tone={check.passed ? 'success' : 'warn'} title={check.label}>
        {check.passed ? 'Your name, headings, entries and bullets were read back from the PDF in the right order.' : 'Some content wasn’t read back as expected:'}
        {check.issues.length > 0 && <ul className="ml-4 mt-1 list-disc">{check.issues.map((i, n) => <li key={n}>{i.message}</li>)}</ul>}
        {check.warnings.map((w) => <p key={w} className="mt-1">{w}</p>)}
      </Alert>
      <details className="rounded-md border border-line p-3"><summary className="cursor-pointer text-sm font-medium">Plain text read from the PDF</summary>
        <pre className="mt-2 max-h-[360px] overflow-auto whitespace-pre-wrap break-words text-[12px]" data-testid="pdf-text">{text}</pre>
      </details>
    </div>
  );
}
