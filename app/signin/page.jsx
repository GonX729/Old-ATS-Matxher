'use client';
import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoginForm } from '@/components/LoginModal';
import { safeNext } from '@/lib/auth/redirect';

function SignIn() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const initialError = params.get('error') === 'expired'
    ? 'That sign-in link has expired or was already used. Sign in below.'
    : null;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight">Sign in to save your work</h1>
      <p className="mt-1 text-sm text-ink-soft">Enter your email and password. Your profile and applications are private to your account.</p>
      <div className="card mt-6 p-5">
        <LoginForm
          next={next}
          initialError={initialError}
          onSuccess={(data) => router.replace(data?.next || next)}
        />
      </div>
    </div>
  );
}

export default function Page() { return <Suspense><SignIn /></Suspense>; }
