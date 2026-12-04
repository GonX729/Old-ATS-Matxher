// HTML rendering of the same ResumeDoc the LaTeX template compiles. Black on white.
const display = (u) => String(u || '').replace(/^mailto:/, '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

export default function ResumePreview({ doc }) {
  if (!doc) return null;
  const c = doc.contact || {};
  const contact = [c.email, c.phone, c.location, ...(c.links || []).map((l) => display(l.url))].filter(Boolean);
  return (
    <article aria-label="Resume preview" className="mx-auto w-full max-w-[720px] bg-white px-6 py-7 font-sans text-[12.5px] leading-[1.38] text-black shadow-sm ring-1 ring-line sm:px-10">
      <header className="text-center">
        <h1 className="text-[22px] font-bold">{c.name || 'Your Name'}</h1>
        {contact.length > 0 && <p className="mt-1 text-[11.5px]">{contact.join(' | ')}</p>}
      </header>
      {doc.sections.map((s) => (
        <section key={s.key} className="mt-3">
          <h2 className="border-b border-black pb-0.5 text-[14px] font-bold">{s.title}</h2>
          <div className="mt-1.5 space-y-2">
            {s.items.map((it) => (
              <div key={it.id}>
                {it.title && (
                  <p><strong>{it.title}</strong></p>
                )}
                {it.title && (it.subtitle || it.url || it.meta || it.metaRight2) && (
                  <p className="text-[11.5px]">
                    {[it.subtitle, it.url && display(it.url)].some(Boolean) && <em>{[it.subtitle, it.url && display(it.url)].filter(Boolean).join(' | ')}</em>}
                    {[it.meta, it.metaRight2].filter(Boolean).map((x, i) => <span key={i}>{(i > 0 || it.subtitle || it.url) ? ' | ' : ''}{x}</span>)}
                  </p>
                )}
                {it.bullets.length > 0 && (
                  <ul className="ml-4 mt-0.5 list-disc">
                    {it.bullets.map((b) => <li key={b.id} data-bullet-id={b.id}>{b.text}</li>)}
                  </ul>
                )}
              </div>
            ))}
            {s.lines.map((l) => <p key={l.label}><strong>{l.label}:</strong> {l.text}</p>)}
          </div>
        </section>
      ))}
    </article>
  );
}
