// LaTeX escaping for user-controlled text. Everything a user or model writes goes
// through escapeLatex() or latexHref(); nothing user-provided is emitted raw.

const UNICODE_MAP = {
  '\u2013': '--', // en dash (emitted as LaTeX ligature intentionally below)
  '\u2014': '---',
  '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"',
  '\u2022': '-', '\u00B7': '·', '\u2026': '...',
  '\u20B9': 'Rs. ', // ₹ — not available in the pdflatex T1 font set
  '\u2192': '->', '\u2190': '<-', '\u2714': '', '\u2713': '',
  '\u00A0': ' ', '\u200B': '', '\uFEFF': '',
};

/** Characters pdflatex+T1+utf8 can typeset without extra packages (Latin-1 + Latin Ext-A). */
function supported(ch) {
  const c = ch.codePointAt(0);
  return (c >= 0x20 && c <= 0x7e) || (c >= 0xa1 && c <= 0x17f) || ch === '\n';
}

/** Returns { text, dropped } where dropped lists characters that could not be typeset. */
export function normalizeUnicode(input) {
  const dropped = [];
  let out = '';
  for (const ch of String(input ?? '').normalize('NFC')) {
    if (ch in UNICODE_MAP) {
      const m = UNICODE_MAP[ch];
      out += m === '--' ? '\u0000ENDASH\u0000' : m === '---' ? '\u0000EMDASH\u0000' : m;
    } else if (ch === '\t' || ch === '\r') out += ' ';
    else if (supported(ch)) out += ch;
    else dropped.push(ch);
  }
  return { text: out, dropped };
}

const ESC = {
  '\\': '\\textbackslash{}',
  '&': '\\&', '%': '\\%', $: '\\$', '#': '\\#', _: '\\_',
  '{': '\\{', '}': '\\}',
  '~': '\\textasciitilde{}', '^': '\\textasciicircum{}',
  '<': '\\textless{}', '>': '\\textgreater{}',
  '"': '\\textquotedbl{}', "'": '\\textquotesingle{}', '`': '\\textasciigrave{}', '|': '\\textbar{}',
};

export function escapeLatex(input) {
  const { text } = normalizeUnicode(input);
  let out = '';
  for (const ch of text.replace(/\s+/g, ' ').trim()) out += ESC[ch] ?? ch;
  return out
    // Break T1 ligatures that would change the characters: -- -> en dash, '' -> ”, !` ?`
    .replace(/-(?=-)/g, '-{}')
    .replace(/,(?=,)/g, ',{}')
    .replace(/\u0000ENDASH\u0000/g, '--')
    .replace(/\u0000EMDASH\u0000/g, '---');
}

/** Normalizes a user URL into a safe absolute http(s)/mailto URL, or '' if unusable. */
export function safeUrl(raw) {
  let u = String(raw ?? '').trim();
  if (!u) return '';
  if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(u)) u = `mailto:${u}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) u = `https://${u.replace(/^\/+/, '')}`;
  let parsed;
  try { parsed = new URL(u); } catch { return ''; }
  if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) return '';
  return parsed.href;
}

/** Human-readable link text: "github.com/user/repo". */
export function displayUrl(raw) {
  const u = safeUrl(raw);
  if (!u) return String(raw ?? '');
  if (u.startsWith('mailto:')) return u.slice(7);
  return u.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
}

/** URL argument for \href: percent-encode anything outside a conservative set, then escape % and #. */
export function latexHref(raw) {
  const u = safeUrl(raw);
  if (!u) return '';
  let enc = '';
  for (const ch of u) {
    if (/[A-Za-z0-9\-._~:/?#@!&+,;=%]/.test(ch)) enc += ch;
    else enc += encodeURIComponent(ch).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  }
  return enc.replace(/\\/g, '%5C').replace(/%/g, '\\%').replace(/#/g, '\\#').replace(/~/g, '\\~{}');
}
