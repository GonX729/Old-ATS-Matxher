'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { api } from '@/lib/client/api';
import LoginModal from '@/components/LoginModal';

const SessionCtx = createContext({ user: undefined, config: null, refresh: () => {}, openLogin: () => {} });
export const useSession = () => useContext(SessionCtx);

const NAV = [
  { href: '/', label: 'New job & ATS', match: (p) => p === '/', icon: 'spark' },
  { href: '/profile', label: 'Profile', match: (p) => p.startsWith('/profile'), icon: 'user' },
  { href: '/applications', label: 'Applications', match: (p) => p.startsWith('/applications'), icon: 'doc' },
];

function NavIcon({ name }) {
  if (name === 'spark') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 shrink-0">
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3M4.7 4.7l2.1 2.1M13.2 13.2l2.1 2.1M15.3 4.7l-2.1 2.1M6.8 13.2l-2.1 2.1" />
      </svg>
    );
  }
  if (name === 'user') {
    return (
      <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 shrink-0">
        <circle cx="10" cy="6.5" r="3" />
        <path strokeLinecap="round" d="M4 16.5c1.3-2.6 3.5-3.8 6-3.8s4.7 1.2 6 3.8" />
      </svg>
    );
  }
  return (
    <svg aria-hidden viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 shrink-0">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 3.5h6.5L15 7v9.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-12a1 1 0 0 1 1-1Z" />
      <path strokeLinecap="round" d="M7.5 10.5h5M7.5 13.5h5" />
    </svg>
  );
}

export default function Shell({ children }) {
  const [user, setUser] = useState(undefined);
  const [config, setConfig] = useState(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const afterLoginRef = useRef(null);
  const pathname = usePathname();
  const router = useRouter();
  const refresh = useCallback(async () => {
    const [me, cfg] = await Promise.all([api('/api/me'), api('/api/config')]);
    setUser(me.ok ? me.data.user : null);
    if (cfg.ok) setConfig(cfg.data);
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const openLogin = useCallback((onAfterSuccess) => {
    afterLoginRef.current = typeof onAfterSuccess === 'function' ? onAfterSuccess : null;
    setLoginOpen(true);
  }, []);

  async function signOut() {
    await api('/api/auth/logout', { method: 'POST' });
    setUser(null);
    router.push('/');
  }

  return (
    <SessionCtx.Provider value={{ user, config, refresh, openLogin }}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-white focus:px-3 focus:py-2">Skip to content</a>

      <div className="flex min-h-screen flex-col md:flex-row">
        {/* Desktop Sidebar */}
        <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen w-56 shrink-0 flex-col justify-between bg-[#0c3025] px-4 py-6 lg:w-60 md:flex">
          <div className="space-y-6">
            <Link href="/" className="flex items-center gap-2.5 px-2 pt-1 font-semibold tracking-tight text-white">
              <span aria-hidden className="grid h-8 w-8 place-items-center rounded-xl bg-cobalt-200 text-sm font-bold text-cobalt-800">Ih</span>
              <div>
                <div className="text-[15px] font-bold leading-tight text-white">InstanHire</div>
                <div className="text-[11px] font-medium text-emerald-100/80">ATS &amp; Resume Studio</div>
              </div>
            </Link>

            <nav aria-label="Main" className="space-y-1 border-t border-white/15 pt-5">
              {NAV.map((n) => {
                const active = n.match(pathname);
                return (
                  <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-cobalt-200 text-cobalt-800' : 'text-emerald-50 hover:bg-white/10 hover:text-white'}`}>
                    <NavIcon name={n.icon} />
                    <span>{n.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="rounded-xl border border-white/20 bg-white/5 p-3 text-sm">
            {user === undefined ? (
              <div className="h-8 animate-pulse rounded-lg bg-emerald-100/60" />
            ) : user ? (
              <div className="space-y-2">
                <p className="truncate text-xs font-medium text-emerald-50" title={user.email}>{user.email}</p>
                <button onClick={signOut} className="btn-ghost btn-sm w-full justify-start px-2 text-emerald-50 hover:bg-white/10 hover:text-white">Sign out</button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-emerald-100">Sign in to save your profile and tailored resumes.</p>
                <button type="button" onClick={() => openLogin()} className="btn-secondary btn-sm w-full">Sign in</button>
              </div>
            )}
          </div>
        </aside>

        {/* Mobile Header */}
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur-md md:hidden">
          <div className="flex h-14 items-center gap-3 px-4">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-ink">
              <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-cobalt-700 text-[13px] font-bold text-white">Ih</span>
              <span>InstanHire</span>
            </Link>
            <div className="ml-auto flex items-center gap-2 text-sm">
              {user === undefined ? null : user ? (
                <button onClick={signOut} className="btn-ghost btn-sm">Sign out</button>
              ) : (
                <button type="button" onClick={() => openLogin()} className="btn-secondary btn-sm">Sign in</button>
              )}
            </div>
          </div>
          <nav aria-label="Main (mobile)" className="flex border-t border-emerald-200/60 bg-white/60 backdrop-blur-sm">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={n.match(pathname) ? 'page' : undefined}
                className={`flex-1 py-2.5 text-center text-sm font-medium transition-colors ${n.match(pathname) ? 'border-b-2 border-cobalt-600 bg-emerald-50/70 text-cobalt-700' : 'text-ink-soft hover:bg-emerald-50/40'}`}>{n.label}</Link>
            ))}
          </nav>
        </header>

        {/* Main Content */}
        <div className="min-w-0 flex-1">
          {config?.aiMode === 'demo' && (
            <div className="border-b border-amber-200/80 bg-amber-50/85 px-4 py-2 text-center text-[13px] text-amber-900 backdrop-blur-sm">
              <strong>Demo mode:</strong> job analysis and suggestions are rule-based, not AI. Add an OpenRouter key to enable AI drafting.
            </div>
          )}
          <main id="main" className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-8 sm:pt-9 lg:px-10">{children}</main>
        </div>
      </div>

      <LoginModal open={loginOpen} onClose={() => setLoginOpen(false)} onSuccess={async (data) => {
        setLoginOpen(false);
        const cb = afterLoginRef.current;
        afterLoginRef.current = null;
        if (cb) await cb(data);
      }} />
    </SessionCtx.Provider>
  );
}
