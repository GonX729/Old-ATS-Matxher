import { describe, it, expect } from 'vitest';
import { createFixtureClient } from '../lib/ai/fixture-client.js';
import { createOpenRouterClient } from '../lib/ai/openrouter.js';
import { extractJob, llmProvider } from '../lib/ai/tasks.js';
import { generateDraft, evidencePayload } from '../lib/analysis/draft.js';
import { extractRequirementsByRules } from '../lib/analysis/extract-rules.js';
import { AIError } from '../lib/ai/errors.js';
import { loadProfile, loadJobText } from './helpers.js';

const jobText = loadJobText('node-backend-intern');
const goodExtract = {
  company: 'Paytrail Labs', title: 'Backend Developer Intern (Node.js)', location: 'Bengaluru', employmentType: 'Internship',
  requirements: [
    { category: 'required', label: 'Node.js and JavaScript', quote: 'Strong fundamentals in JavaScript and Node.js', eligibilityType: null, years: [] },
    { category: 'required', label: 'PostgreSQL', quote: 'Working knowledge of PostgreSQL', eligibilityType: null, years: [] },
    { category: 'preferred', label: 'Docker', quote: 'Exposure to Docker', eligibilityType: null, years: [] },
    { category: 'eligibility', label: '2026/2027 graduates', quote: 'Open to students graduating in 2026 or 2027', eligibilityType: 'graduation_year', years: [2026, 2027] },
  ],
};

describe('job extraction task', () => {
  it('accepts valid output and assigns stable IDs', async () => {
    const client = createFixtureClient([goodExtract]);
    const r = await extractJob({ client, model: 'm', jobText });
    expect(r.requirements.map((x) => x.id)).toEqual(['req_1', 'req_2', 'req_3', 'req_4']);
    expect(client.calls[0].messages[1].content).toContain('<job_posting>');
    expect(client.calls[0].jsonSchema.additionalProperties).toBe(false);
  });
  it('repairs malformed JSON once', async () => {
    const client = createFixtureClient(['{"company": "Paytrail", oops', goodExtract]);
    const r = await extractJob({ client, model: 'm', jobText });
    expect(r.requirements).toHaveLength(4);
    expect(client.calls).toHaveLength(2);
    expect(client.calls[1].messages.at(-1).content).toMatch(/failed validation/);
  });
  it('fails with a retryable error after one failed repair', async () => {
    const client = createFixtureClient(['not json', 'still not json']);
    await expect(extractJob({ client, model: 'm', jobText })).rejects.toMatchObject({ code: 'bad_output', retryable: true });
    expect(client.calls).toHaveLength(2);
  });
  it('rejects quotes that do not appear in the posting (tolerating whitespace)', async () => {
    const invented = structuredClone(goodExtract);
    invented.requirements[1].quote = 'Expert in Kubernetes and AWS';
    const spaced = structuredClone(goodExtract);
    spaced.requirements[0].quote = 'Strong   fundamentals in\nJavaScript and Node.js';
    const client = createFixtureClient([invented, spaced]);
    const r = await extractJob({ client, model: 'm', jobText });
    expect(client.calls[1].messages.at(-1).content).toMatch(/not an exact quote/);
    expect(r.requirements[0].quote).toMatch(/Strong/);
  });
});

describe('drafting task', () => {
  const profile = loadProfile('ananya');
  const job = { ...goodExtract, requirements: goodExtract.requirements.map((r, i) => ({ id: `req_${i + 1}`, ...r })) };
  const good = {
    matches: [
      { requirementId: 'req_1', status: 'supported', evidenceIds: ['exp_kirana_b1'], explanation: 'Your internship used Express.js on Node.js.' },
      { requirementId: 'req_2', status: 'supported', evidenceIds: ['prj_saarthi_c2'], explanation: 'You used a database.' }, // over-claim
      { requirementId: 'req_3', status: 'no_evidence', evidenceIds: [], explanation: 'No Docker yet.' },
    ],
    suggestions: [
      { targetEntryId: 'prj_saarthi', targetBulletId: 'prj_saarthi_c1', proposedText: 'Built a WhatsApp AI tutor for Class 10 science students using Node.js and n8n', evidenceIds: ['prj_saarthi_c1', 'prj_saarthi'], requirementIds: ['req_1'], reason: 'Names the audience and stack.' },
      { targetEntryId: 'prj_saarthi', targetBulletId: 'prj_saarthi_c2', proposedText: 'Stored chat history for 2,000+ students in PostgreSQL', evidenceIds: ['prj_saarthi_c2'], requirementIds: ['req_2'], reason: 'Matches PostgreSQL.' }, // fabricated
    ],
    questions: [{ question: 'What did you personally implement for incoming WhatsApp messages?', requirementIds: ['req_1'], entryId: 'prj_saarthi' }],
  };

  it('caps over-claims, drops fabricated bullets, keeps faithful ones', async () => {
    const provider = llmProvider(createFixtureClient([good]), { draftModel: 'x' });
    const d = await generateDraft({ profile, job, provider });
    const pg = d.matches.find((m) => m.requirementId === 'req_2');
    expect(pg.status).toBe('no_evidence'); // model said supported; deterministic check wins
    expect(d.suggestions.map((s) => s.proposedText)).toEqual(['Built a WhatsApp AI tutor for Class 10 science students using Node.js and n8n']);
    expect(d.removedSuggestions).toHaveLength(1);
    expect(d.notices[0]).toMatch(/removed/);
    expect(d.questions).toHaveLength(1);
  });

  it('repairs unknown evidence IDs, then fails cleanly if they persist', async () => {
    const bad = structuredClone(good);
    bad.suggestions[0].evidenceIds = ['prj_made_up'];
    const ok = await generateDraft({ profile, job, provider: llmProvider(createFixtureClient([bad, good])) });
    expect(ok.suggestions.length).toBeGreaterThan(0);
    await expect(generateDraft({ profile, job, provider: llmProvider(createFixtureClient([bad, bad])) })).rejects.toMatchObject({ code: 'bad_output' });
  });

  it('sends no contact details to the model', async () => {
    const client = createFixtureClient([good]);
    await generateDraft({ profile, job, provider: llmProvider(client) });
    const sent = JSON.stringify(client.calls[0].messages);
    for (const secret of ['ananya.rao.dev@example.com', '98765', 'Ananya Rao', 'linkedin']) expect(sent).not.toContain(secret);
    expect(evidencePayload(profile).find((e) => e.kind === 'education')).toBeUndefined();
  });
});

describe('OpenRouter client transport', () => {
  const okBody = { id: 'x', model: 'openai/gpt-4o-mini', choices: [{ message: { content: '{"a":1}' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } };
  const resp = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers });

  it('retries a 429 then succeeds, honouring the request format', async () => {
    const seen = [];
    const fetchImpl = async (url, init) => { seen.push(JSON.parse(init.body)); return seen.length === 1 ? resp(429, { error: { message: 'rate' } }, { 'retry-after': '0' }) : resp(200, okBody); };
    const c = createOpenRouterClient({ apiKey: 'k', fetchImpl, backoffMs: 1 });
    const r = await c.complete({ model: 'm', messages: [], schemaName: 's', jsonSchema: {} });
    expect(r.content).toBe('{"a":1}');
    expect(seen[0].response_format).toMatchObject({ type: 'json_schema', json_schema: { name: 's', strict: true } });
    expect(seen[0].provider).toEqual({ require_parameters: true });
  });
  it('gives up after bounded rate-limit retries', async () => {
    let n = 0;
    const c = createOpenRouterClient({ apiKey: 'k', fetchImpl: async () => { n++; return resp(429, {}); }, backoffMs: 1, maxRetries: 2 });
    await expect(c.complete({ model: 'm', messages: [] })).rejects.toMatchObject({ code: 'rate_limited', retryable: true });
    expect(n).toBe(3);
  });
  it('times out a hung request', async () => {
    const fetchImpl = (url, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    const c = createOpenRouterClient({ apiKey: 'k', fetchImpl, timeoutMs: 20, maxRetries: 1, backoffMs: 1 });
    await expect(c.complete({ model: 'm', messages: [] })).rejects.toMatchObject({ code: 'timeout' });
  });
  it('does not retry an auth failure and reports missing key', async () => {
    let n = 0;
    const c = createOpenRouterClient({ apiKey: 'k', fetchImpl: async () => { n++; return resp(401, {}); } });
    await expect(c.complete({ model: 'm', messages: [] })).rejects.toMatchObject({ code: 'auth' });
    expect(n).toBe(1);
    await expect(createOpenRouterClient({ apiKey: '' }).complete({})).rejects.toBeInstanceOf(AIError);
  });
});
