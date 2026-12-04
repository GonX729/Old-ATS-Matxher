import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-12">
      <div className="card p-6 text-center">
        <p className="text-sm font-semibold text-cobalt-700">404</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">Page not found</h1>
        <p className="mt-2 text-sm text-ink-soft">The page you’re looking for doesn’t exist or was moved.</p>
        <div className="mt-5">
          <Link href="/" className="btn-primary">Back to RoleDraft</Link>
        </div>
      </div>
    </div>
  );
}
