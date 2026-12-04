'use client';

export function Spinner({ label = 'Loading' }) {
  return <span role="status" aria-label={label} className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent align-[-2px]" />;
}

const TONES = {
  error: 'border-red-200 bg-red-50 text-red-900',
  warn: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-cobalt-100 bg-cobalt-50 text-cobalt-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
};
export function Alert({ tone = 'info', title, children, action }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-5 py-3.5 text-sm backdrop-blur-md ${TONES[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

// Status always shown as text + symbol, never colour alone.
const STATUS = {
  supported: { text: 'Supported', sym: '✓', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  needs_confirmation: { text: 'Needs confirmation', sym: '?', cls: 'bg-amber-50 text-amber-900 border-amber-200' },
  no_evidence: { text: 'No evidence yet', sym: '–', cls: 'bg-white/70 text-ink-soft border-line' },
  meets: { text: 'Meets', sym: '✓', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  conflict: { text: 'Conflict', sym: '!', cls: 'bg-red-50 text-red-800 border-red-200' },
  unknown: { text: 'Check yourself', sym: '?', cls: 'bg-white/70 text-ink-soft border-line' },
  pending: { text: 'Not reviewed', sym: '•', cls: 'bg-white/70 text-ink-soft border-line' },
  accepted: { text: 'Accepted', sym: '✓', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  rejected: { text: 'Rejected', sym: '✕', cls: 'bg-white/60 text-ink-muted border-line' },
  draft: { text: 'Draft', sym: '•', cls: 'bg-emerald-50/50 text-ink-soft border-line' },
  exported: { text: 'Exported', sym: '✓', cls: 'bg-cobalt-50 text-cobalt-800 border-cobalt-100' },
};
export function Status({ value, children }) {
  const s = STATUS[value] || STATUS.pending;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${s.cls}`}>
      <span aria-hidden>{s.sym}</span>{children || s.text}
    </span>
  );
}

export function Section({ title, description, children, actions, id }) {
  return (
    <section id={id} className="card p-4 sm:p-5" aria-labelledby={id ? `${id}-h` : undefined}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={id ? `${id}-h` : undefined} className="h-section">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
