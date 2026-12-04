// Classifies a fetched page: a single job posting, a careers page with several
// roles, or something that does not contain a usable job description.
import * as cheerio from 'cheerio';

const ROLE_WORDS = /\b(engineer|developer|intern|internship|analyst|designer|manager|scientist|associate|architect|specialist|consultant|lead|sde|trainee|executive|administrator|tester|qa|devops|programmer|fellow|apprentice)\b/i;
const JOB_HREF = /\/(jobs?|careers?|positions?|openings?|vacanc(y|ies)|roles?|j|o|apply)\/[^?#]*[\w-]{3,}|boards\.greenhouse\.io\/[^/]+\/jobs\/\d+|jobs\.lever\.co\/[^/]+\/[0-9a-f-]{8,}|jobs\.ashbyhq\.com\/[^/]+\/[0-9a-f-]{8,}|apply\.workable\.com\/[^/]+\/j\//i;
const CLOSED = /(no longer accepting applications|position has been filled|this job (has )?(expired|is closed|is no longer available)|job (posting )?(is )?no longer available|applications (are )?closed|this (role|position|opening) (is|has been) closed|the job you are looking for (is|was)|job not found)/i;
const LOGIN = /(sign in to (view|see|continue|apply)|log ?in to (view|see|continue)|join (now )?to (view|see)|please (sign|log) in)/i;

export function htmlToText(html) {
  const $ = cheerio.load(`<div id="__root">${html}</div>`);
  return blockText($, $('#__root'));
}

function blockText($, root) {
  root.find('script,style,noscript,svg,iframe,template').remove();
  root.find('br').replaceWith('\n');
  root.find('li').each((_, el) => { $(el).prepend('\n- '); $(el).append('\n'); });
  root.find('p,div,section,article,h1,h2,h3,h4,h5,h6,tr,ul,ol,header,footer,dd,dt').each((_, el) => { $(el).prepend('\n'); $(el).append('\n'); });
  return root.text().replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function jsonLdNodes($) {
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const data = JSON.parse($(el).contents().text());
      const walk = (n) => {
        if (!n || typeof n !== 'object') return;
        if (Array.isArray(n)) return n.forEach(walk);
        const t = n['@type'];
        if (t === 'JobPosting' || (Array.isArray(t) && t.includes('JobPosting'))) out.push(n);
        if (n['@graph']) walk(n['@graph']);
        if (n.itemListElement) walk(n.itemListElement.map((x) => x.item || x));
      };
      walk(data);
    } catch { /* ignore malformed JSON-LD */ }
  });
  return out;
}

const s = (v) => (typeof v === 'string' ? v : Array.isArray(v) ? v.filter((x) => typeof x === 'string').join(', ') : v?.name || '');
function ldLocation(jp) {
  const locs = Array.isArray(jp.jobLocation) ? jp.jobLocation : jp.jobLocation ? [jp.jobLocation] : [];
  const names = locs.map((l) => [l.address?.addressLocality, l.address?.addressRegion].filter(Boolean).join(', ')).filter(Boolean);
  if (jp.jobLocationType === 'TELECOMMUTE') names.push('Remote');
  return [...new Set(names)].join(' / ');
}

const norm = (t) => t.toLowerCase().replace(/\s+/g, ' ');

/** Is most of the JSON-LD description also visible on the page? */
function overlap(ldText, visible) {
  const v = norm(visible);
  const sentences = ldText.split(/\n|(?<=[.!?])\s/).map((x) => norm(x).trim()).filter((x) => x.length > 25);
  if (!sentences.length) return 0;
  return sentences.filter((x) => v.includes(x)).length / sentences.length;
}

function mainText($) {
  const root = $('main, article, [role=main], .job-description, #job-description, .posting, .job').first();
  const pick = root.length ? root : $('body');
  const clone = pick.clone();
  clone.find('nav,footer,header:not(article header),form,[aria-hidden=true],.cookie,#cookie-banner').remove();
  return blockText($, clone);
}

export function classifyPage({ url, status, body, contentType = 'text/html' }) {
  const u = new URL(url);
  if (/(^|\.)docs\.google\.com$/.test(u.hostname) && u.pathname.includes('/forms') || /(^|\.)forms\.gle$/.test(u.hostname) || /(typeform\.com|forms\.office\.com|jotform\.com|tally\.so)$/.test(u.hostname)) {
    return { kind: 'fallback', reason: 'form', message: 'This link opens an application form, which doesn’t include the job description.' };
  }
  if (status === 404 || status === 410) return { kind: 'fallback', reason: 'closed', message: `The page returned “not found” (${status}) — the role may have closed or the link may be wrong.` };
  if (status === 401 || status === 403) return { kind: 'fallback', reason: 'login', message: 'The page requires signing in, so we can’t read the job description.' };
  if (status >= 400) return { kind: 'fallback', reason: 'unreachable', message: `The site returned an error (${status}).` };

  const $ = cheerio.load(/json/.test(contentType) ? '' : body);
  const pageTitle = $('title').first().text().trim();
  const h1 = $('h1').first().text().trim();
  const visible = mainText($);
  const postings = jsonLdNodes($);

  // Several JobPostings, or many links to individual roles → careers page.
  const links = [];
  const seen = new Set();
  $('a[href]').each((_, a) => {
    const text = $(a).text().replace(/\s+/g, ' ').trim();
    let href;
    try { href = new URL($(a).attr('href'), url).href; } catch { return; }
    if (href.split('#')[0] === url.split('#')[0] || seen.has(href)) return;
    const words = text.split(' ').length;
    if (words >= 1 && words <= 12 && text.length <= 90 && ROLE_WORDS.test(text) && JOB_HREF.test(href)) { seen.add(href); links.push({ title: text, url: href }); }
  });

  const single = postings.length === 1 ? postings[0] : null;
  const ldDescription = single ? htmlToText(s(single.description)) : '';
  const looksLikeOnePosting = (single && (ldDescription.length > 300 || visible.length > 1200)) || (!postings.length && links.length < 2 && visible.length > 400);

  if (postings.length > 1 || (!looksLikeOnePosting && links.length >= 2)) {
    const roles = postings.length > 1
      ? postings.map((p) => ({ title: s(p.title), url: p.url ? new URL(p.url, url).href : null, location: ldLocation(p) })).filter((r) => r.title)
      : links.slice(0, 50);
    const usable = roles.filter((r) => r.url);
    if (usable.length >= 2) return { kind: 'roles', roles: usable, message: `This looks like a careers page with ${usable.length} openings. Pick the role you’re applying for.` };
    return { kind: 'fallback', reason: 'insufficient', message: 'This page lists several roles, but we couldn’t identify separate links for them.' };
  }

  const fullText = `${pageTitle}\n${visible}`;
  if (CLOSED.test(fullText)) return { kind: 'fallback', reason: 'closed', message: 'The page says this role is closed or no longer available.' };
  if (single?.validThrough && Date.parse(single.validThrough) < Date.now()) return { kind: 'fallback', reason: 'closed', message: `This posting expired on ${String(single.validThrough).slice(0, 10)}.` };
  if (LOGIN.test(visible) && visible.length < 1500 && !single) return { kind: 'fallback', reason: 'login', message: 'The page asks you to sign in before showing the job, so we can’t read it.' };

  // Resolve JSON-LD vs visible text: prefer what the visitor can see.
  const notes = [];
  let description;
  let source;
  if (single && visible.length > 300 && overlap(ldDescription, visible) >= 0.4) { description = visible; source = 'visible_text'; }
  else if (single && ldDescription.length > 300) {
    description = ldDescription; source = 'structured_data';
    if (visible.length > 300) notes.push('The structured job data and the visible page text differ; we used the structured data because the visible page did not contain a full description.');
  } else { description = visible; source = 'visible_text'; }

  let title = single ? s(single.title) : '';
  if (title && h1 && !norm(visible).includes(norm(title)) && source === 'visible_text') { notes.push(`The page heading (“${h1}”) differs from the structured title (“${title}”); we used the heading.`); title = h1; }
  if (!title) title = h1 || pageTitle.split(/[|–-]/)[0].trim();
  const company = single ? s(single.hiringOrganization) : ($('meta[property="og:site_name"]').attr('content') || '').trim();

  if (description.replace(/\s+/g, ' ').length < 250) {
    return { kind: 'fallback', reason: 'insufficient', message: 'We found a page, but it doesn’t contain enough of the job description to analyze.', partial: { title, company } };
  }
  return {
    kind: 'job',
    job: {
      title, company,
      location: single ? ldLocation(single) : '',
      employmentType: single ? s(single.employmentType).replace(/_/g, ' ').toLowerCase() : '',
      description: description.slice(0, 30000),
      source, notes,
    },
  };
}
