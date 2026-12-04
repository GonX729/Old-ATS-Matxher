// Minimal OpenRouter client (OpenAI-compatible chat completions + JSON-schema output).
// Server-only: the API key never leaves this module.
import { AIError } from './errors.js';
import { log } from '../server/log.js';

const ENDPOINT = process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1/chat/completions';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createOpenRouterClient({
  apiKey = process.env.OPENROUTER_API_KEY,
  fetchImpl = globalThis.fetch,
  timeoutMs = Number(process.env.OPENROUTER_TIMEOUT_MS || 45000),
  maxRetries = Number(process.env.OPENROUTER_MAX_RETRIES || 2),
  backoffMs = 1000,
} = {}) {
  return {
    name: 'openrouter',
    async complete({ model, messages, schemaName, jsonSchema, task }) {
      if (!apiKey) throw new AIError('not_configured', 'OPENROUTER_API_KEY is not set');
      let lastErr;
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        const t0 = Date.now();
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), timeoutMs);
        try {
          const res = await fetchImpl(ENDPOINT, {
            method: 'POST',
            signal: ac.signal,
            headers: {
              authorization: `Bearer ${apiKey}`,
              'content-type': 'application/json',
              'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
              'X-Title': 'InstanHire',
            },
            body: JSON.stringify({
              model,
              messages,
              temperature: 0.2,
              response_format: { type: 'json_schema', json_schema: { name: schemaName, strict: true, schema: jsonSchema } },
              provider: { require_parameters: true }, // only route to providers that honour response_format
            }),
          });
          const ms = Date.now() - t0;
          if (res.status === 429 || res.status >= 500 || res.status === 408) {
            const ra = Number(res.headers.get('retry-after'));
            lastErr = new AIError(res.status === 429 ? 'rate_limited' : 'provider_error', res.status === 429 ? 'The AI provider is rate-limiting requests.' : `The AI provider returned ${res.status}.`, { retryable: true, status: res.status });
            log('ai_request', { task, model, status: res.status, ms, attempt });
            if (attempt < maxRetries) { await sleep(Math.min(ra > 0 ? ra * 1000 : backoffMs * 2 ** attempt, 8000)); continue; }
            throw lastErr;
          }
          if (res.status === 401 || res.status === 403) throw new AIError('auth', 'The AI provider rejected the API key.', { status: res.status });
          if (res.status === 402) throw new AIError('provider_error', 'The OpenRouter account has insufficient credits.', { status: 402 });
          const body = await res.json().catch(() => null);
          if (!res.ok || !body) {
            log('ai_request', { task, model, status: res.status, ms, attempt });
            throw new AIError('provider_error', body?.error?.message || `The AI provider returned ${res.status}.`, { status: res.status, retryable: res.status >= 500 });
          }
          if (body.error) throw new AIError('provider_error', body.error.message || 'Provider error', { retryable: true });
          const content = body.choices?.[0]?.message?.content;
          log('ai_request', { task, model: body.model || model, status: res.status, ms, attempt, usage: body.usage ? { prompt: body.usage.prompt_tokens, completion: body.usage.completion_tokens, cost: body.usage.cost } : null, finish: body.choices?.[0]?.finish_reason });
          if (typeof content !== 'string' || !content.trim()) throw new AIError('bad_output', 'The AI provider returned an empty response.', { retryable: true });
          return { content, model: body.model || model, usage: body.usage || null };
        } catch (err) {
          if (err.name === 'AbortError' || err.name === 'TimeoutError') {
            lastErr = new AIError('timeout', 'The AI request timed out.', { retryable: true });
            log('ai_request', { task, model, status: 'timeout', ms: Date.now() - t0, attempt });
            if (attempt < maxRetries) { await sleep(backoffMs * 2 ** attempt); continue; }
            throw lastErr;
          }
          if (err instanceof AIError) throw err;
          lastErr = new AIError('provider_error', `Could not reach the AI provider: ${err.message}`, { retryable: true });
          if (attempt < maxRetries) { await sleep(backoffMs * 2 ** attempt); continue; }
          throw lastErr;
        } finally {
          clearTimeout(timer);
        }
      }
      throw lastErr;
    },
  };
}
