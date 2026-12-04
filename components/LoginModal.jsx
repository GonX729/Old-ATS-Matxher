'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/client/api';
import { useSession } from '@/components/Shell';
import { Alert, Spinner } from '@/components/ui';

export function LoginForm({ next = '/', initialError = null, onSuccess }) {
  const { refresh } = useSession();
  const [mode, setMode] = useState('signin');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [confirmed, setConfirmed] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    const r = await api('/api/auth/password', { method: 'POST', body: { identifier, password, mode, next } });
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    if (r.data.delivery === 'confirm') {
      setBusy(false);
      setConfirmed(r.data.identifier);
      return;
    }
    await refresh();
    setBusy(false);
    if (onSuccess) onSuccess(r.data);
  }

  if (confirmed) {
    return (
      <div className="space-y-3">
        <Alert tone="success" title="Confirm your account">We sent a confirmation message to {confirmed}. Once confirmed, sign in with your password.</Alert>
        <button type="button" className="btn-ghost btn-sm" onClick={() => { setConfirmed(null); setMode('signin'); }}>Back to sign in</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div role="tablist" aria-label="Authentication mode" className="inline-flex rounded-lg border border-emerald-200/80 bg-white/70 p-0.5 text-xs backdrop-blur-sm">
        {[['signin', 'Sign in'], ['signup', 'Create account']].map(([m, l]) => (
          <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); }}
            className={`rounded-md px-3 py-1.5 font-medium transition-colors ${mode === m ? 'bg-cobalt-600 text-white shadow-xs' : 'text-ink-soft hover:bg-cobalt-50'}`}>
            {l}
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="login-identifier" className="label">Email</label>
        <input id="login-identifier" className="input" type="email" autoComplete="email" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="you@college.edu" />
      </div>
      <div>
        <label htmlFor="login-password" className="label">Password</label>
        <input id="login-password" className="input" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
      </div>
      {mode === 'signup' && (
        <div>
          <label htmlFor="login-confirm-password" className="label">Confirm password</label>
          <input id="login-confirm-password" className="input" type="password" autoComplete="new-password" minLength={6} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Re-enter password" />
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? <><Spinner /> {mode === 'signup' ? 'Creating account…' : 'Signing in…'}</> : (mode === 'signup' ? 'Create account' : 'Sign in')}
      </button>
    </form>
  );
}

export default function LoginModal({ open, onClose, onSuccess }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-emerald-950/30 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="login-modal-title" onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className="card relative w-full max-w-md p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="login-modal-title" className="text-lg font-bold tracking-tight">Sign in or create account</h2>
            <p className="mt-0.5 text-sm text-ink-soft">Use your email and password to save your profile and tailored resumes.</p>
          </div>
          <button type="button" aria-label="Close sign-in popup" onClick={onClose} className="rounded px-2 py-1 text-sm text-ink-muted hover:bg-cobalt-50 hover:text-ink">✕</button>
        </div>
        <LoginForm onSuccess={onSuccess} />
      </div>
    </div>
  );
}
