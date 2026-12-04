'use client';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner, Section } from '@/components/ui';
import ResumePreview from '@/components/ResumePreview';
import { buildResumeDoc } from '@/lib/resume/build';
import { safeNext } from '@/lib/auth/redirect';

const uid = (p) => `${p}_${(globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 10)}`;
const EMPTY = { contact: { name: '', email: '', phone: '', location: '', links: [] }, education: [], experience: [], projects: [], skills: [], certifications: [], achievements: [] };
const blank = {
  education: () => ({ id: uid('edu'), institution: '', degree: '', field: '', location: '', startYear: '', endYear: '', status: 'expected', score: '', coursework: [] }),
  experience: () => ({ id: uid('exp'), kind: 'internship', organization: '', title: '', location: '', start: '', end: '', bullets: [{ id: uid('b'), text: '' }] }),
  projects: () => ({ id: uid('prj'), kind: 'personal', title: '', url: '', tech: [], summary: '', role: '', date: '', contributions: [{ id: uid('c'), text: '' }] }),
  certifications: () => ({ id: uid('cert'), name: '', issuer: '', date: '', url: '' }),
  achievements: () => ({ id: uid('ach'), text: '' }),
};

/** Drop empty rows so optional fields never block saving. */
function clean(p) {
  const t = (s) => String(s || '').trim();
  return {
    contact: { ...p.contact, links: p.contact.links.filter((l) => t(l.url)).map((l) => ({ ...l, label: t(l.label) || 'Link' })) },
    education: p.education.filter((e) => t(e.institution)),
    experience: p.experience.filter((e) => t(e.organization) && t(e.title)).map((e) => ({ ...e, bullets: e.bullets.filter((b) => t(b.text)) })),
    projects: p.projects.filter((x) => t(x.title)).map((x) => ({ ...x, contributions: x.contributions.filter((b) => t(b.text)) })),
    skills: p.skills.filter((s) => t(s.name)),
    certifications: p.certifications.filter((c) => t(c.name)),
    achievements: p.achievements.filter((a) => t(a.text)),
  };
}

function Field({ label, value, onChange, placeholder, type = 'text', className = '', hint, ...rest }) {
  const id = useMemo(() => uid('f'), []);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">{label}</label>
      <input id={id} className="input" type={type} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...rest} />
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}
function Select({ label, value, onChange, options }) {
  const id = useMemo(() => uid('f'), []);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}
function BulletList({ label, items, onChange, prefix, placeholder }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="space-y-2">
        {items.map((b, i) => (
          <div key={b.id} className="flex gap-2">
            <textarea aria-label={`${label} ${i + 1}`} className="input min-h-[44px] flex-1" rows={2} value={b.text} placeholder={placeholder}
              onChange={(e) => onChange(items.map((x) => (x.id === b.id ? { ...x, text: e.target.value } : x)))} />
            <button type="button" className="btn-ghost btn-sm self-start" aria-label={`Remove ${label.toLowerCase()} ${i + 1}`} onClick={() => onChange(items.filter((x) => x.id !== b.id))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...items, { id: uid(prefix), text: '' }])}>+ Add line</button>
      </div>
    </fieldset>
  );
}
function EntryCard({ title, onRemove, children }) {
  return (
    <div className="rounded-xl border border-emerald-200/75 bg-white/60 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="truncate text-sm font-semibold">{title}</p>
        <button type="button" className="btn-ghost btn-sm text-red-700" onClick={onRemove}>Remove</button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function ProfileEditor() {
  const { user } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const requestedNext = params.get('next');
  const next = requestedNext ? safeNext(requestedNext) : null;
  const [state, setState] = useState({ loading: true });
  const [p, setP] = useState(EMPTY);
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [save, setSave] = useState({ status: 'idle' });
  const [imp, setImp] = useState({ status: 'idle' });
  const [pasteText, setPasteText] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (user === null) {
      const returnTo = next ? '/profile?next=' + encodeURIComponent(next) : '/profile';
      router.replace('/signin?next=' + encodeURIComponent(returnTo));
    }
    if (!user) return;
    api('/api/profile').then((r) => {
      if (!r.ok) { setState({ error: r.error }); return; }
      setP(r.data.data); setRevision(r.data.revision); setState({ loading: false, exists: r.data.exists });
    });
  }, [user, router, next]);

  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (fn) => { setP((cur) => fn(structuredClone(cur))); setDirty(true); setSave({ status: 'idle' }); };
  const setList = (key, list) => update((d) => { d[key] = list; return d; });
  const patchItem = (key, id, patch) => update((d) => { d[key] = d[key].map((x) => (x.id === id ? { ...x, ...patch } : x)); return d; });

  async function onSave() {
    setSave({ status: 'saving' });
    const data = clean(p);
    const r = await api('/api/profile', { method: 'PUT', body: { data, revision } });
    if (!r.ok) { setSave({ status: 'error', error: r.error, issues: r.data.issues }); return; }
    setP(r.data.data); setRevision(r.data.revision); setDirty(false);
    setSave({ status: 'saved' });
    if (next) router.push(next);
  }

  async function runImport(form, body) {
    setImp({ status: 'loading' });
    const r = await api('/api/profile/import', { method: 'POST', form, body });
    if (fileRef.current) fileRef.current.value = '';
    if (!r.ok) { setImp({ status: 'error', error: r.error }); return; }
    setImp({ status: 'review', profile: r.data.profile, counts: r.data.counts });
  }
  function onFile(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    const form = new FormData();
    form.append('file', f);
    runImport(form);
  }
  function applyImport(mode) {
    const ip = imp.profile;
    update((d) => {
      if (mode === 'replace') return ip;
      for (const k of ['name', 'email', 'phone', 'location']) if (!d.contact[k]) d.contact[k] = ip.contact[k];
      d.contact.links = [...d.contact.links, ...ip.contact.links.filter((l) => !d.contact.links.some((x) => x.url === l.url))];
      for (const k of ['education', 'experience', 'projects', 'certifications', 'achievements']) d[k] = [...d[k], ...ip[k]];
      d.skills = [...d.skills, ...ip.skills.filter((s) => !d.skills.some((x) => x.name.toLowerCase() === s.name.toLowerCase()))];
      return d;
    });
    setImp({ status: 'applied' });
  }

  async function deleteAll() {
    if (!window.confirm('Delete your profile, saved jobs, drafts and exported resumes? This cannot be undone.')) return;
    const r = await api('/api/profile', { method: 'DELETE' });
    if (r.ok) { setP(EMPTY); setRevision(0); setDirty(false); setState({ loading: false, exists: false }); setSave({ status: 'deleted' }); }
    else setSave({ status: 'error', error: r.error });
  }

  if (!user || state.loading) return <p className="text-ink-soft"><Spinner /> Loading your profile…</p>;
  if (state.error) return <Alert tone="error">{state.error}</Alert>;
  const isEmpty = !p.education.length && !p.projects.length && !p.experience.length && !p.contact.name;
  const doc = buildResumeDoc(clean(p));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Your master profile</h1>
        <p className="mt-1 text-sm text-ink-soft">Everything Instanhire may say about you comes from here. Add more projects than fit on one page — each application picks the relevant ones.</p>
      </div>
      {next && <Alert tone="info">Fill in the basics and save — you’ll go straight back to tailoring. Only your name, education and at least one project or experience are needed.</Alert>}

      <Section id="import" title={isEmpty ? 'Start with your existing resume' : 'Import from a resume'} description="Upload a text-based PDF or DOCX. We read it once to fill the form below and don’t keep the file.">
        <div className="flex flex-wrap gap-2">
          <label className="btn-secondary cursor-pointer">
            <input ref={fileRef} type="file" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only" onChange={onFile} data-testid="resume-upload" />
            Upload PDF or DOCX
          </label>
          <button type="button" className="btn-ghost" onClick={() => setImp({ status: 'paste' })}>Paste resume text</button>
          {isEmpty && <button type="button" className="btn-ghost" onClick={() => { setImp({ status: 'idle' }); update((d) => { d.education.push(blank.education()); d.projects.push(blank.projects()); return d; }); }}>Start manually</button>}
        </div>
        <div className="mt-3 space-y-3" aria-live="polite">
          {imp.status === 'loading' && <p className="text-sm text-ink-soft"><Spinner /> Reading your resume…</p>}
          {imp.status === 'error' && <Alert tone="error" title="Import didn’t work">{imp.error} Your profile has not been changed.</Alert>}
          {imp.status === 'paste' && (
            <div>
              <label htmlFor="paste-resume" className="label">Resume text</label>
              <textarea id="paste-resume" className="input min-h-[160px]" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
              <button type="button" className="btn-secondary btn-sm mt-2" onClick={() => runImport(undefined, { text: pasteText })}>Read this text</button>
            </div>
          )}
          {imp.status === 'review' && (
            <div className="rounded-md border border-cobalt-100 bg-cobalt-50/50 p-3">
              <p className="text-sm font-semibold">We found: {Object.entries(imp.counts).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(', ') || 'very little'}.</p>
              <p className="mt-1 text-sm text-ink-soft">Nothing is saved yet. Load it into the form, check every field, then press Save.</p>
              <details className="mt-2"><summary className="cursor-pointer text-sm font-medium text-cobalt-700">Preview what was extracted</summary>
                <div className="mt-2 max-h-[420px] overflow-auto"><ResumePreview doc={buildResumeDoc(imp.profile)} /></div>
              </details>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-primary btn-sm" onClick={() => (isEmpty || window.confirm('Replace everything in the form with the imported resume?')) && applyImport('replace')}>{isEmpty ? 'Load into form' : 'Replace form contents'}</button>
                {!isEmpty && <button type="button" className="btn-secondary btn-sm" onClick={() => applyImport('merge')}>Add as extra entries</button>}
                <button type="button" className="btn-ghost btn-sm" onClick={() => setImp({ status: 'idle' })}>Discard</button>
              </div>
            </div>
          )}
          {imp.status === 'applied' && <Alert tone="info">Imported into the form. Review the fields below — especially dates and what you personally did — then save.</Alert>}
        </div>
      </Section>

      <Section id="contact" title="Contact" description="Shown at the top of your resume. Never sent to the AI.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name" value={p.contact.name} onChange={(v) => update((d) => { d.contact.name = v; return d; })} autoComplete="name" />
          <Field label="Email" type="email" value={p.contact.email} onChange={(v) => update((d) => { d.contact.email = v; return d; })} autoComplete="email" />
          <Field label="Phone (optional)" value={p.contact.phone} onChange={(v) => update((d) => { d.contact.phone = v; return d; })} autoComplete="tel" />
          <Field label="City (optional)" value={p.contact.location} onChange={(v) => update((d) => { d.contact.location = v; return d; })} placeholder="Pune, Maharashtra" />
        </div>
        <div className="mt-3 space-y-2">
          <p className="label">Links (GitHub, LinkedIn, portfolio)</p>
          {p.contact.links.map((l) => (
            <div key={l.id} className="flex gap-2">
              <input aria-label="Link label" className="input w-28" value={l.label} placeholder="GitHub" onChange={(e) => update((d) => { d.contact.links = d.contact.links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)); return d; })} />
              <input aria-label="Link URL" className="input flex-1" value={l.url} placeholder="github.com/username" onChange={(e) => update((d) => { d.contact.links = d.contact.links.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)); return d; })} />
              <button type="button" className="btn-ghost btn-sm" aria-label="Remove link" onClick={() => update((d) => { d.contact.links = d.contact.links.filter((x) => x.id !== l.id); return d; })}>✕</button>
            </div>
          ))}
          <button type="button" className="btn-ghost btn-sm" onClick={() => update((d) => { d.contact.links.push({ id: uid('lnk'), label: '', url: '' }); return d; })}>+ Add link</button>
        </div>
      </Section>

      <Section id="education" title="Education" actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setList('education', [...p.education, blank.education()])}>+ Add</button>}>
        <div className="space-y-3">
          {!p.education.length && <p className="text-sm text-ink-muted">Add your degree — it’s used to check batch and degree eligibility.</p>}
          {p.education.map((e) => (
            <EntryCard key={e.id} title={e.institution || 'New education'} onRemove={() => setList('education', p.education.filter((x) => x.id !== e.id))}>
              <Field className="sm:col-span-2" label="College / school" value={e.institution} onChange={(v) => patchItem('education', e.id, { institution: v })} />
              <Field label="Degree" value={e.degree} placeholder="B.Tech" onChange={(v) => patchItem('education', e.id, { degree: v })} />
              <Field label="Branch / field" value={e.field} placeholder="Computer Science and Engineering" onChange={(v) => patchItem('education', e.id, { field: v })} />
              <Field label="Start year" value={e.startYear} inputMode="numeric" onChange={(v) => patchItem('education', e.id, { startYear: v })} />
              <Field label="Graduation year" value={e.endYear} inputMode="numeric" onChange={(v) => patchItem('education', e.id, { endYear: v })} hint="Used to check batch eligibility." />
              <Select label="Status" value={e.status} onChange={(v) => patchItem('education', e.id, { status: v })} options={[['expected', 'Pursuing (expected)'], ['completed', 'Completed'], ['unknown', 'Not specified']]} />
              <Field label="CGPA / percentage (optional)" value={e.score} placeholder="CGPA 8.4/10" onChange={(v) => patchItem('education', e.id, { score: v })} />
              <Field className="sm:col-span-2" label="Relevant coursework (optional, comma-separated)" value={e.coursework.join(', ')} onChange={(v) => patchItem('education', e.id, { coursework: v.split(',').map((s) => s.trim()).filter(Boolean) })} />
            </EntryCard>
          ))}
        </div>
      </Section>

      <Section id="projects" title="Projects" description="For freshers, projects carry the resume. Keep what the project is separate from what you did." actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setList('projects', [...p.projects, blank.projects()])}>+ Add</button>}>
        <div className="space-y-3">
          {!p.projects.length && <p className="text-sm text-ink-muted">No projects yet. Add personal, academic, hackathon or team projects.</p>}
          {p.projects.map((x) => (
            <EntryCard key={x.id} title={x.title || 'New project'} onRemove={() => setList('projects', p.projects.filter((y) => y.id !== x.id))}>
              <Field className="sm:col-span-2" label="Project title" value={x.title} onChange={(v) => patchItem('projects', x.id, { title: v })} />
              <Select label="Type" value={x.kind} onChange={(v) => patchItem('projects', x.id, { kind: v })} options={[['personal', 'Personal project'], ['academic', 'Academic project'], ['team', 'Team project'], ['hackathon', 'Hackathon project'], ['open-source', 'Open-source contribution'], ['coursework', 'Coursework project']]} />
              <Field label="Your role (optional)" value={x.role} placeholder="Solo / Backend (team of 4)" onChange={(v) => patchItem('projects', x.id, { role: v })} />
              <Field label="Tech used (comma-separated)" value={x.tech.join(', ')} placeholder="React, Node.js, MongoDB" onChange={(v) => patchItem('projects', x.id, { tech: v.split(',').map((s) => s.trim()).filter(Boolean) })} />
              <Field label="Year (optional)" value={x.date} onChange={(v) => patchItem('projects', x.id, { date: v })} />
              <Field className="sm:col-span-2" label="Link (optional)" value={x.url} placeholder="github.com/you/project" onChange={(v) => patchItem('projects', x.id, { url: v })} />
              <Field className="sm:col-span-2" label="What is the project? (overall goal)" value={x.summary} placeholder="A WhatsApp bot that answers Class 10 science doubts" onChange={(v) => patchItem('projects', x.id, { summary: v })} hint="Context only — not shown as your achievement." />
              <div className="sm:col-span-2"><BulletList label="What did YOU do?" prefix="c" placeholder="Built the … using …" items={x.contributions} onChange={(list) => patchItem('projects', x.id, { contributions: list })} /></div>
            </EntryCard>
          ))}
        </div>
      </Section>

      <Section id="experience" title="Internships and work" description="Optional. Leave empty if you haven’t had one — the section won’t appear on your resume." actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setList('experience', [...p.experience, blank.experience()])}>+ Add</button>}>
        <div className="space-y-3">
          {p.experience.map((x) => (
            <EntryCard key={x.id} title={x.title || x.organization || 'New experience'} onRemove={() => setList('experience', p.experience.filter((y) => y.id !== x.id))}>
              <Field label="Role title" value={x.title} placeholder="Backend Engineering Intern" onChange={(v) => patchItem('experience', x.id, { title: v })} />
              <Field label="Organization" value={x.organization} onChange={(v) => patchItem('experience', x.id, { organization: v })} />
              <Select label="Type" value={x.kind} onChange={(v) => patchItem('experience', x.id, { kind: v })} options={[['internship', 'Internship'], ['employment', 'Paid employment'], ['freelance', 'Freelance'], ['volunteer', 'Volunteer']]} />
              <Field label="Location (optional)" value={x.location} placeholder="Remote" onChange={(v) => patchItem('experience', x.id, { location: v })} />
              <Field label="Start" value={x.start} placeholder="May 2025" onChange={(v) => patchItem('experience', x.id, { start: v })} />
              <Field label="End" value={x.end} placeholder="Jul 2025 / Present" onChange={(v) => patchItem('experience', x.id, { end: v })} />
              <div className="sm:col-span-2"><BulletList label="What you did" prefix="b" placeholder="Wrote … for …" items={x.bullets} onChange={(list) => patchItem('experience', x.id, { bullets: list })} /></div>
            </EntryCard>
          ))}
        </div>
      </Section>

      <Section id="skills" title="Skills" description="List only what you can discuss in an interview. Group them with a category if you like.">
        <div className="flex flex-wrap gap-2">
          {p.skills.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-50/75 py-1 pl-3 pr-1 text-sm backdrop-blur-sm">
              {s.name}{s.category && <span className="text-xs text-ink-muted">· {s.category}</span>}
              <button type="button" aria-label={`Remove ${s.name}`} className="grid h-6 w-6 place-items-center rounded-full hover:bg-slate-200" onClick={() => setList('skills', p.skills.filter((x) => x.id !== s.id))}>✕</button>
            </span>
          ))}
        </div>
        <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const names = String(f.get('skill') || '').split(',').map((s) => s.trim()).filter(Boolean);
          if (!names.length) return;
          setList('skills', [...p.skills, ...names.filter((n) => !p.skills.some((s) => s.name.toLowerCase() === n.toLowerCase())).map((name) => ({ id: uid('sk'), name, category: String(f.get('category') || '').trim() }))]);
          e.currentTarget.reset();
        }}>
          <input name="skill" aria-label="Skill name(s)" className="input flex-1 sm:max-w-xs" placeholder="e.g. C++, Git" />
          <input name="category" aria-label="Category" className="input w-40" placeholder="Category (optional)" list="skill-cats" />
          <datalist id="skill-cats"><option value="Languages" /><option value="Frontend" /><option value="Backend" /><option value="Databases" /><option value="Tools" /></datalist>
          <button className="btn-secondary btn-sm">Add</button>
        </form>
      </Section>

      <Section id="certifications" title="Certifications (optional)" actions={<button type="button" className="btn-secondary btn-sm" onClick={() => setList('certifications', [...p.certifications, blank.certifications()])}>+ Add</button>}>
        <div className="space-y-3">
          {p.certifications.map((c) => (
            <EntryCard key={c.id} title={c.name || 'New certification'} onRemove={() => setList('certifications', p.certifications.filter((x) => x.id !== c.id))}>
              <Field className="sm:col-span-2" label="Name" value={c.name} onChange={(v) => patchItem('certifications', c.id, { name: v })} />
              <Field label="Issuer" value={c.issuer} onChange={(v) => patchItem('certifications', c.id, { issuer: v })} />
              <Field label="Year" value={c.date} onChange={(v) => patchItem('certifications', c.id, { date: v })} />
            </EntryCard>
          ))}
        </div>
      </Section>

      <Section id="achievements" title="Achievements (optional)" description="Hackathons, ranks, scholarships, positions of responsibility.">
        <BulletList label="Achievements" prefix="ach" items={p.achievements} onChange={(list) => setList('achievements', list)} placeholder="Top 10 of 180 teams at …" />
      </Section>

      <Section id="danger" title="Your data">
        <p className="text-sm text-ink-soft">Uploaded resumes are read once and never stored. Delete your profile, saved jobs and exported resumes at any time.</p>
        <button type="button" className="btn-secondary btn-sm mt-3 text-red-700" onClick={deleteAll}>Delete all my data</button>
      </Section>

      <div className="card p-3"><button className="btn-ghost btn-sm" type="button" onClick={() => setShowPreview((s) => !s)} aria-expanded={showPreview}>{showPreview ? 'Hide' : 'Show'} full-profile preview</button>
        {showPreview && <div className="mt-3 overflow-x-auto"><ResumePreview doc={doc} /></div>}
      </div>

      <div className="sticky bottom-3 z-20">
        <div className="card flex flex-wrap items-center justify-between gap-2 p-3 shadow-md" aria-live="polite">
          <span className="text-sm">
            {save.status === 'saving' && <><Spinner /> Saving…</>}
            {save.status === 'saved' && <span className="text-emerald-800">✓ Saved (version {revision})</span>}
            {save.status === 'deleted' && <span>All your data was deleted.</span>}
            {save.status === 'error' && <span className="text-red-800">{save.error}{save.issues?.length ? ` (${save.issues.map((i) => i.path).join(', ')})` : ''}</span>}
            {save.status === 'idle' && (dirty ? <span className="text-amber-900">Unsaved changes</span> : <span className="text-ink-muted">{revision ? `All changes saved · version ${revision}` : 'Not saved yet'}</span>)}
          </span>
          <div className="flex gap-2">
            {next && !dirty && revision > 0 && <Link className="btn-secondary btn-sm" href={next}>Back to tailoring</Link>}
            <button className="btn-primary btn-sm" onClick={onSave} disabled={save.status === 'saving' || (!dirty && revision > 0)}>{next ? 'Save and continue' : 'Save profile'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Page() { return <Suspense><ProfileEditor /></Suspense>; }
