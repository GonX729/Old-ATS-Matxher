// Structured call with schema validation, semantic validation and ONE bounded repair.
import { AIError } from './errors.js';
import { log } from '../server/log.js';

export function parseJsonLoose(s) {
  const t = String(s).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(t);
}

export async function runStructured({ client, model, task, system, user, schemaName, jsonSchema, zod, validate }) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  let lastProblems = [];
  for (let round = 0; round < 2; round++) {
    const res = await client.complete({ model, messages, schemaName, jsonSchema, task });
    let problems = [];
    let value;
    try {
      const parsed = zod.safeParse(parseJsonLoose(res.content));
      if (!parsed.success) problems = parsed.error.issues.slice(0, 8).map((i) => `${i.path.join('.')}: ${i.message}`);
      else { value = parsed.data; problems = validate ? validate(value) : []; }
    } catch (e) {
      problems = [`Response was not valid JSON (${e.message.slice(0, 80)})`];
    }
    if (!problems.length) return { value, model: res.model, usage: res.usage, repaired: round > 0 };
    lastProblems = problems;
    log('ai_output_rejected', { task, round, problems: problems.length });
    messages.push({ role: 'assistant', content: res.content.slice(0, 20000) });
    messages.push({ role: 'user', content: `Your previous output failed validation:\n- ${problems.slice(0, 10).join('\n- ')}\nReturn the complete corrected JSON object only, following the schema. Use only IDs and quotes from the input.` });
  }
  throw new AIError('bad_output', `The AI response could not be validated (${lastProblems[0] || 'unknown problem'}). Please retry.`, { retryable: true });
}
