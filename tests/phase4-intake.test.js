import { describe, it, expect } from 'vitest';
import { intakeUrl, intakeText } from '../lib/intake/intake.js';
import { isPublicIp, validateUrlShape } from '../lib/intake/ssrf.js';
import { loadFixture, loadJobText } from './helpers.js';

const PUBLIC = '93.184.216.34';
const dnsTable = { 'jobs.paytrail.example.com': PUBLIC, 'pixelwise.example.com': PUBLIC, 'forms.gle': PUBLIC, 'docs.google.com': PUBLIC, 'bit.ly': PUBLIC, 'evil.example.com': '10.0.0.5', 'rebind.example.com': PUBLIC, 'www.linkedin.com': PUBLIC, 'tiny.example.com': PUBLIC };
const resolver = async (h) => { if (!dnsTable[h]) throw new Error('ENOTFOUND'); return [{ address: dnsTable[h], family: 4 }]; };
const html = (name, status = 200) => ({ status, headers: { 'content-type': 'text/html; charset=utf-8' }, body: Buffer.from(loadFixture(`pages/${name}`)) });
const redirect = (location) => ({ status: 302, headers: { location }, body: Buffer.alloc(0) });
const routes = {
  'https://jobs.paytrail.example.com/careers/jobs/backend-intern': html('direct-posting.html'),
  'https://pixelwise.example.com/careers': html('careers-list.html'),
  'https://pixelwise.example.com/careers/frontend-developer-intern': html('frontend-role.html'),
  'https://forms.gle/AbC123': redirect('https://docs.google.com/forms/d/e/1FAIpQL/viewform'),
  'https://docs.google.com/forms/d/e/1FAIpQL/viewform': html('google-form.html'),
  'https://pixelwise.example.com/careers/data-analyst': html('expired.html'),
  'https://pixelwise.example.com/careers/old-role': html('expired.html', 404),
  'https://bit.ly/sneaky': redirect('http://169.254.169.254/latest/meta-data/'),
  'https://rebind.example.com/x': redirect('https://evil.example.com/admin'),
  'https://www.linkedin.com/jobs/view/123': html('login-wall.html'),
  'https://tiny.example.com/jobs/sde-intern': html('thin-jsonld.html'),
};
const requested = [];
const transport = { async request(url) { requested.push(url.href); const r = routes[url.href]; if (!r) throw new Error('no route'); return r; } };
const go = (u) => intakeUrl(u, { transport, resolver });

describe('SSRF protection', () => {
  it('classifies addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.16.0.1', '169.254.169.254', '::1', 'fc00::1', '::ffff:127.0.0.1', '0.0.0.0', '100.64.0.1']) expect(isPublicIp(ip), ip).toBe(false);
    expect(isPublicIp('8.8.8.8')).toBe(true);
  });
  it('rejects bad schemes, ports, credentials and local names', () => {
    for (const u of ['file:///etc/passwd', 'ftp://x.com/a', 'http://localhost:3000', 'http://127.0.0.1/', 'http://[::1]/', 'http://2130706433/', 'https://user:pw@x.com/', 'https://x.com:22/', 'http://intranet/', 'http://metadata.google.internal/']) {
      expect(() => validateUrlShape(u), u).toThrow();
    }
  });
  it('blocks hosts resolving to private IPs and private redirect targets without fetching them', async () => {
    requested.length = 0;
    expect(await go('https://evil.example.com/jobs')).toMatchObject({ kind: 'fallback', reason: 'blocked' });
    expect(await go('https://bit.ly/sneaky')).toMatchObject({ kind: 'fallback', reason: 'blocked' });
    expect(await go('https://rebind.example.com/x')).toMatchObject({ kind: 'fallback', reason: 'blocked' });
    expect(requested.some((u) => u.includes('169.254') || u.includes('evil.example.com'))).toBe(false);
  });
});

describe('job intake', () => {
  it('direct posting: uses visible text, keeps structured metadata, and treats page text as data', async () => {
    const r = await go('https://jobs.paytrail.example.com/careers/jobs/backend-intern');
    expect(r.kind).toBe('job');
    expect(r.job).toMatchObject({ title: 'Backend Developer Intern (Node.js)', company: 'Paytrail Labs', location: 'Bengaluru, KA', source: 'visible_text' });
    expect(r.job.description).toContain('Familiarity with Git'); // only in visible text
    expect(r.job.description).not.toContain('© Paytrail'); // footer stripped
  });
  it('careers page: returns a role picker instead of merging roles', async () => {
    const r = await go('https://pixelwise.example.com/careers');
    expect(r.kind).toBe('roles');
    expect(r.roles.map((x) => x.title)).toEqual(['Frontend Developer Intern', 'UI/UX Design Intern', 'Backend Engineer (Node.js)']);
    const picked = await go(r.roles[0].url);
    expect(picked.kind).toBe('job');
    expect(picked.job.description).toContain('Only 2027 batch students are eligible');
    expect(picked.job.description).not.toContain('UI/UX Design Intern');
  });
  it('shortened link to an application form falls back to paste', async () => {
    const r = await go('https://forms.gle/AbC123');
    expect(r).toMatchObject({ kind: 'fallback', reason: 'form' });
  });
  it('expired and missing postings fall back', async () => {
    expect(await go('https://pixelwise.example.com/careers/data-analyst')).toMatchObject({ kind: 'fallback', reason: 'closed' });
    expect(await go('https://pixelwise.example.com/careers/old-role')).toMatchObject({ kind: 'fallback', reason: 'closed' });
  });
  it('login walls fall back', async () => {
    expect(await go('https://www.linkedin.com/jobs/view/123')).toMatchObject({ kind: 'fallback', reason: 'login' });
  });
  it('JS-rendered page with only structured data uses the JobPosting description', async () => {
    const r = await go('https://tiny.example.com/jobs/sde-intern');
    expect(r.kind).toBe('job');
    expect(r.job.source).toBe('structured_data');
    expect(r.job.description).toContain('Familiarity with SQL databases');
  });
  it('pasted text works; very short text is refused with guidance', () => {
    expect(intakeText(loadJobText('frontend-intern')).kind).toBe('job');
    expect(intakeText('Hiring SDE intern, DM me')).toMatchObject({ kind: 'fallback', reason: 'insufficient' });
  });
});
