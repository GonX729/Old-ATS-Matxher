'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner, Status } from '@/components/ui';

const fmt = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Applications() {
  const { user } = useSession();
  const router = useRouter();
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (user === null) router.replace('/signin?next=/applications');
    if (!user) return;
    api('/api/applications').then((r) => setState(r.ok ? { items: r.data.applications } : { error: r.error }));
  }, [user, router]);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My applications</h1>
          <p className="mt-1 text-sm text-ink-soft">Every job you tailored for, with the exact resume you exported.</p>
        </div>
        <Link href="/" className="btn-primary btn-sm">New job</Link>
      </div>
      <div className="mt-5" aria-live="polite">
        {state.loading && <p className="text-ink-soft"><Spinner /> Loading…</p>}
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.items && !state.items.length && (
          <div className="card p-6 text-center">
            <p className="font-semibold">No applications yet</p>
            <p className="mt-1 text-sm text-ink-soft">Paste a job link to start your first tailored resume.</p>
            <Link href="/" className="btn-primary btn-sm mt-4">Analyze a job</Link>
          </div>
        )}
        <ul className="space-y-3">
          {state.items?.map((a) => (
            <li key={a.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm text-ink-muted">{a.company || 'Company not stated'}</p>
                  <h2 className="truncate font-semibold"><Link href={`/applications/${a.id}`} className="hover:underline">{a.title || 'Untitled role'}</Link></h2>
                  <p className="mt-0.5 text-xs text-ink-muted">Saved {fmt(a.created_at)}{a.latest && ` · Version ${a.latest.versionNo} exported ${fmt(a.latest.createdAt)}`}</p>
                </div>
                <Status value={a.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href={`/applications/${a.id}`} className="btn-secondary btn-sm">{a.status === 'exported' ? 'Open' : 'Continue draft'}</Link>
                {a.latest && <a className="btn-secondary btn-sm" href={`/api/versions/${a.latest.id}/pdf`}>Download PDF (v{a.latest.versionNo})</a>}
                {a.source_url && <a className="btn-ghost btn-sm" href={a.source_url} target="_blank" rel="noreferrer noopener">Original posting ↗</a>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
