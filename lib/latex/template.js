// The single trusted LaTeX template. Only this template is ever compiled; user
// content enters solely through escapeLatex()/latexHref().
import { escapeLatex as e, latexHref, displayUrl } from './escape.js';

export const TEMPLATE_VERSION = 'classic-1';

const PREAMBLE = String.raw`\documentclass[10pt]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{lmodern}
\usepackage[a4paper,left=0.6in,right=0.6in,top=0.5in,bottom=0.5in]{geometry}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks,pdfusetitle]{hyperref}
\input{glyphtounicode}
\pdfgentounicode=1
\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0pt}
\hyphenpenalty=10000
\exhyphenpenalty=10000
\raggedright
\renewcommand{\familydefault}{\sfdefault}
\titleformat{\section}{\large\bfseries}{}{0pt}{}[\vspace{-7pt}\rule{\textwidth}{0.4pt}]
\titlespacing*{\section}{0pt}{9pt}{5pt}
\setlist[itemize]{leftmargin=1.3em,itemsep=1pt,topsep=2pt,parsep=0pt,label=\textbullet}
`;

function contactLine(c) {
  const parts = [];
  if (c.email) parts.push(`\\href{${latexHref(c.email)}}{${e(c.email)}}`);
  if (c.phone) parts.push(e(c.phone));
  if (c.location) parts.push(e(c.location));
  for (const l of c.links || []) {
    const href = latexHref(l.url);
    if (!href) continue;
    parts.push(`\\href{${href}}{${e(displayUrl(l.url))}}`);
  }
  return parts.join(' \\textbar{} ');
}

function item(it) {
  let sub = e(it.subtitle);
  if (it.url && latexHref(it.url)) {
    const link = `\\href{${latexHref(it.url)}}{${e(displayUrl(it.url))}}`;
    sub = sub ? `${sub} \\textbar{} ${link}` : link;
  }
  const out = [];
  if (it.title) {
    // Title alone on line 1 (it may wrap); dates/location on line 2 in one font size, so
    // text extraction keeps them next to their entry instead of floating them elsewhere.
    out.push(`\\textbf{${e(it.title)}}\\par`);
    const second = [sub ? `\\textit{${sub}}` : '', e(it.meta), e(it.metaRight2)].filter(Boolean).join(' \\textbar{} ');
    if (second) out.push(`{\\small ${second}}\\par`);
  }
  if (it.bullets.length) {
    out.push('\\begin{itemize}');
    for (const b of it.bullets) out.push(`  \\item ${e(b.text)}`);
    out.push('\\end{itemize}');
  }
  return out.join('\n');
}

export function renderTex(doc) {
  const c = doc.contact || {};
  const body = [];
  body.push('\\begin{center}');
  body.push(`{\\LARGE\\bfseries ${e(c.name || 'Your Name')}}\\par\\vspace{3pt}`);
  const cl = contactLine(c);
  if (cl) body.push(`{\\small ${cl}}\\par`);
  body.push('\\end{center}');
  for (const s of doc.sections) {
    body.push(`\\section*{${e(s.title)}}`);
    for (const it of s.items) body.push(item(it), '\\vspace{3pt}');
    for (const l of s.lines) body.push(`\\textbf{${e(l.label)}:} ${e(l.text)}\\par`);
  }
  return `${PREAMBLE}\\hypersetup{pdftitle={${e(c.name || 'Resume')} Resume}}\n\\begin{document}\n${body.join('\n')}\n\\end{document}\n`;
}
