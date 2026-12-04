'use client';
// After sign-in: save the job the visitor previewed and open its workspace.
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, storeGet, storeSet, PENDING_JOB_KEY } from '@/lib/client/api';
import { Alert, Spinner } from '@/components/ui';

export default function Continue() {
  const router = useRouter();
  const [error, setError] = useState(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const pending = storeGet(PENDING_JOB_KEY);
      if (!pending?.job) { router.replace('/applications'); return; }
      const j = pending.job;
      const r = await api('/api/applications', { method: 'POST', body: { description: j.description, sourceType: j.sourceType, sourceUrl: j.sourceUrl, finalUrl: j.finalUrl, meta: { company: j.company, title: j.title, location: j.location, employmentType: j.employmentType } } });
      if (r.status === 401) { router.replace('/signin?next=/continue'); return; }
      if (!r.ok) { setError(r.error); return; }
      storeSet(PENDING_JOB_KEY, null);
      router.replace(`/applications/${r.data.id}`);
    })();
  }, [router]);
  return (
    <div className="mx-auto max-w-md py-10 text-center">
      {error ? (
        <Alert tone="error" title="We couldn’t save the job" action={<Link className="btn-secondary btn-sm" href="/">Back to the job preview</Link>}>{error} Your job preview is still saved in this browser.</Alert>
      ) : (
        <p className="text-ink-soft"><Spinner /> Saving the job you picked…</p>
      )}
    </div>
  );
}
