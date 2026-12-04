// Heuristic resume text → profile draft. The user reviews every field before saving;
// nothing here is written to the profile automatically.
import { newId, ProfileSchema } from '../resume/schema.js';
import { detectTerms } from '../analysis/lexicon.js';

const SECTIONS = [
  ['education', /^(education|academic (details|background|qualifications?)|academics|qualifications?)$/i],
  ['experience', /^((work |professional )?experience|internships?|employment( history)?|work history|internship experience)$/i],
  ['projects', /^((academic |personal |key |technical )?projects?)$/i],
  ['skills', /^((technical |key |core )?skills( summary)?|technologies|tech stack|tools( & technologies)?)$/i],
  ['certifications', /^(certifications?|certificates?|courses|licenses? (and|&) certifications)$/i],
  ['achievements', /^(achievements?|awards?( (and|&) achievements)?|honou?rs|accomplishments|extra-?curricular( activities)?|positions? of responsibility)$/i],
];
const BULLET = /^\s*(?:[-*•·▪◦‣●–]|\d+[.)])\s+/;
const DATE = /((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(19|20)\d{2}\s*(?:[-–—]|to)\s*((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?((19|20)\d{2}|present|current|now|ongoing)|((jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+)?(19|20)\d{2}/i;

function sectionOf(line) {
  const t = line.replace(/[:\s]+$/, '').trim();
  if (t.length > 45) return null;
  for (const [k, re] of SECTIONS) if (re.test(t)) return k;
  return null;
}

function splitDate(line) {
  const m = line.match(DATE);
  if (!m) return { text: line.trim(), start: '', end: '' };
  const text = (line.slice(0, m.index) + line.slice(m.index + m[0].length)).replace(/[|,–—-]\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  const parts = m[0].split(/\s*(?:[-–—]|to)\s*/i);
  return { text, start: parts[0]?.trim() || '', end: parts[1]?.trim() || '' };
}

/** Group lines into entries: a heading line followed by bullet/continuation lines. */
function entries(lines) {
  const out = [];
  let cur = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (BULLET.test(raw)) {
      if (!cur) { cur = { head: [], bullets: [] }; out.push(cur); }
      cur.bullets.push(line.replace(BULLET, '').trim());
    } else if (cur && cur.bullets.length && /^[a-z(]/.test(line)) {
      cur.bullets[cur.bullets.length - 1] += ` ${line}`; // wrapped bullet
    } else if (cur && !cur.bullets.length && cur.head.length < 3) {
      cur.head.push(line);
    } else {
      cur = { head: [line], bullets: [] };
      out.push(cur);
    }
  }
  return out;
}

export function parseResumeText(text) {
  const lines = String(text).replace(/\r/g, '').split('\n');
  const contact = { name: '', email: '', phone: '', location: '', links: [] };
  const buckets = { header: [] };
  let cur = 'header';
  for (const l of lines) {
    const s = sectionOf(l.trim());
    if (s) { cur = s; buckets[cur] ||= []; continue; }
    (buckets[cur] ||= []).push(l);
  }
  const all = String(text);
  contact.email = all.match(/[\w.+-]+@[\w-]+\.[\w.-]+/)?.[0] || '';
  contact.phone = all.match(/(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/)?.[0] || '';
  const noEmails = all.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ');
  const urls = [...new Set((noEmails.match(/(https?:\/\/)?(www\.)?(github\.com|linkedin\.com\/in|gitlab\.com|([a-z0-9-]+\.)+(dev|me|io|app|in|site|tech))\/?[\w./?=#%-]*/gi) || []).map((u) => u.replace(/[.,;)]+$/, '')))];
  const headerText = buckets.header.join(' ').replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ');
  contact.links = urls.filter((u) => headerText.includes(u)).slice(0, 6).map((u) => ({ id: newId('lnk'), label: /github/i.test(u) ? 'GitHub' : /linkedin/i.test(u) ? 'LinkedIn' : 'Portfolio', url: u }));
  contact.name = buckets.header.map((l) => l.trim()).find((l) => /^[A-Za-z][A-Za-z .'-]{2,40}$/.test(l) && l.split(/\s+/).length <= 5) || '';

  const profile = { contact, education: [], experience: [], projects: [], skills: [], certifications: [], achievements: [] };

  for (const e of entries(buckets.education || [])) {
    const head = e.head.join(' | ');
    const { start, end } = splitDate(head.replace(/(expected|exp\.)\s+/gi, ''));
    const clean = (h) => splitDate(h.replace(/(expected|exp\.)\s+/gi, '')).text.replace(/[\s–—-]+$/, '');
    const inst = e.head.map(clean).find((h) => /(institute|university|college|school|iit|nit|iiit|vidyalaya|academy)/i.test(h)) || clean(e.head[0]);
    const degLine = (e.head.map(clean).find((h) => h !== inst) || '').split(/\s+\|\s+/)[0];
    const deg = degLine.match(/(?<![A-Za-z])(B\.?\s?Tech|B\.E\.?|BCA|MCA|M\.?\s?Tech|B\.?Sc|M\.?Sc|BBA|MBA|Diploma|Class (X|XII|10|12)(th)?|HSC|SSC)(?![A-Za-z])/i)?.[0] || '';
    const score = all && (head.match(/(CGPA|GPA|SGPA)[:\s]*[\d.]+(\s*\/\s*10)?|[\d.]+\s*(CGPA|GPA)|\d{2}(\.\d+)?\s*%/i)?.[0] || '');
    const field = degLine.replace(deg, '').replace(score, '').replace(/^[\s,|–-]*(in|of)?\s*/i, '').replace(/[·|,\s–-]+$/, '').replace(/\s*·\s*$/, '').trim();
    const cw = e.bullets.find((b) => /coursework/i.test(b));
    profile.education.push({ id: newId('edu'), institution: inst.replace(/[·|]+$/, '').trim().slice(0, 160) || 'Institution', degree: deg, field: field.slice(0, 120), location: '', startYear: start.match(/\d{4}/)?.[0] || '', endYear: (end.match(/\d{4}/)?.[0]) || '', status: /expected|present|pursuing/i.test(head) ? 'expected' : 'unknown', score: score.slice(0, 40), coursework: cw ? cw.replace(/^.*coursework:?\s*/i, '').split(/,\s*/).filter(Boolean).slice(0, 20) : [] });
  }

  for (const e of entries(buckets.experience || [])) {
    const { text: h0, start, end } = splitDate(e.head.join(' | '));
    const segs = h0.split(/\s*(?:\||·|—|–| - | at |,)\s*/).filter(Boolean);
    const kindText = h0.toLowerCase();
    profile.experience.push({
      id: newId('exp'),
      kind: /intern/.test(kindText) ? 'internship' : /freelanc/.test(kindText) ? 'freelance' : /volunteer/.test(kindText) ? 'volunteer' : 'employment',
      title: (segs[0] || 'Role').replace(/\((internship|full-time)\)/i, '').trim().slice(0, 160),
      organization: (segs[1] || 'Organization').replace(/\((internship|full-time)\)/i, '').trim().slice(0, 160),
      location: (segs[2] || '').slice(0, 80), start, end,
      bullets: e.bullets.slice(0, 12).map((t) => ({ id: newId('b'), text: t.slice(0, 600) })),
    });
  }

  for (const e of entries(buckets.projects || [])) {
    const { text: h0, start } = splitDate(e.head[0] || 'Project');
    const rest = e.head.slice(1).join(' | ');
    const url = (e.head.join(' ').match(/(https?:\/\/)?(www\.)?github\.com\/[\w./-]+/i) || [])[0] || '';
    const tech = detectTerms([rest, h0].join(' '));
    const k = rest.toLowerCase();
    profile.projects.push({
      id: newId('prj'),
      kind: /hackathon/.test(k) ? 'hackathon' : /team/.test(k) ? 'team' : /academic|course/.test(k) ? 'academic' : 'personal',
      title: h0.split(/\s+\|\s+/)[0].slice(0, 160),
      url, tech, summary: '', role: '', date: start,
      contributions: e.bullets.slice(0, 12).map((t) => ({ id: newId('c'), text: t.slice(0, 600) })),
    });
  }

  for (const l of buckets.skills || []) {
    const line = l.replace(BULLET, '').trim();
    if (!line) continue;
    const m = line.match(/^([A-Za-z &/]{2,30}):\s*(.+)$/);
    const cat = m ? m[1].trim() : '';
    for (const name of (m ? m[2] : line).split(/\s*[,;|•]\s*/)) {
      const n = name.trim().replace(/\.$/, '');
      if (n && n.length <= 40 && !profile.skills.some((s) => s.name.toLowerCase() === n.toLowerCase())) profile.skills.push({ id: newId('sk'), name: n, category: cat });
    }
  }
  for (const e of entries(buckets.certifications || [])) {
    if (e.head.length) {
      const dated = e.head.map(splitDate);
      const words = dated.filter((d) => d.text);
      const date = dated.find((d) => d.start)?.start || '';
      if (words[0]) profile.certifications.push({ id: newId('cert'), name: words[0].text.slice(0, 160), issuer: (words[1]?.text || '').slice(0, 120), date, url: '' });
    }
    for (const t of e.bullets) {
      const { text, start } = splitDate(t);
      if (text) profile.certifications.push({ id: newId('cert'), name: text.slice(0, 160), issuer: '', date: start, url: '' });
    }
  }
  for (const e of entries(buckets.achievements || [])) for (const t of [...e.head, ...e.bullets]) profile.achievements.push({ id: newId('ach'), text: t.slice(0, 400) });

  const parsed = ProfileSchema.safeParse(profile);
  const counts = Object.fromEntries(['education', 'experience', 'projects', 'skills', 'certifications', 'achievements'].map((k) => [k, profile[k].length]));
  return { profile: parsed.success ? parsed.data : null, counts, error: parsed.success ? null : parsed.error.issues[0]?.message };
}
