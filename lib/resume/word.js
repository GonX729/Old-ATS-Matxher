const esc = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const displayUrl = (u) =>
  String(u || '').replace(/^mailto:/, '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

/**
 * Generates an editable Word-compatible HTML document (.doc) from a ResumeDoc.
 */
export function buildResumeWordDoc(doc) {
  const c = doc?.contact || {};
  const contact = [c.email, c.phone, c.location, ...(c.links || []).map((l) => displayUrl(l.url))].filter(Boolean);

  const sectionsHtml = (doc?.sections || [])
    .map((s) => {
      const itemsHtml = (s.items || [])
        .map((it) => {
          const sub = [it.subtitle, it.url && displayUrl(it.url)].filter(Boolean).join(' | ');
          const meta = [it.meta, it.metaRight2].filter(Boolean).join(' | ');
          const metaLine = [sub && `<i>${esc(sub)}</i>`, meta && esc(meta)].filter(Boolean).join(' | ');
          const bulletsHtml = (it.bullets || []).length
            ? `<ul style="margin:2pt 0 6pt 16pt;padding:0;">${it.bullets
                .map((b) => `<li style="margin:1pt 0;">${esc(b.text)}</li>`)
                .join('')}</ul>`
            : '';
          return `
            <div style="margin-bottom:6pt;">
              ${it.title ? `<div style="font-weight:bold;">${esc(it.title)}</div>` : ''}
              ${metaLine ? `<div style="font-size:10pt;">${metaLine}</div>` : ''}
              ${bulletsHtml}
            </div>`;
        })
        .join('');

      const linesHtml = (s.lines || [])
        .map((l) => `<div style="margin:2pt 0;"><b>${esc(l.label)}:</b> ${esc(l.text)}</div>`)
        .join('');

      return `
        <div style="margin-top:10pt;">
          <div style="font-size:11.5pt;font-weight:bold;border-bottom:1pt solid #000;padding-bottom:2pt;margin-bottom:5pt;">${esc(s.title)}</div>
          ${itemsHtml}
          ${linesHtml}
        </div>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8" />
<title>${esc(c.name || 'Resume')}</title>
<style>
  @page { size: letter; margin: 0.5in; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 10.5pt; line-height: 1.35; color: #000; }
</style>
</head>
<body>
  <div style="text-align:center;margin-bottom:8pt;">
    <div style="font-size:18pt;font-weight:bold;">${esc(c.name || 'Your Name')}</div>
    ${contact.length ? `<div style="font-size:9.5pt;margin-top:2pt;">${esc(contact.join(' | '))}</div>` : ''}
  </div>
  ${sectionsHtml}
</body>
</html>`;
}
