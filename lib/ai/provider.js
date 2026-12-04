import { demoProvider } from '../analysis/draft.js';
import { createOpenRouterClient } from './openrouter.js';
import { llmProvider } from './tasks.js';

/** 'openrouter' when a key is configured, otherwise the clearly-labelled rule-based demo. */
export function getProvider() {
  const mode = process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'demo');
  if (mode === 'openrouter') return llmProvider(createOpenRouterClient());
  return demoProvider;
}
export const providerMode = () => (process.env.AI_PROVIDER || (process.env.OPENROUTER_API_KEY ? 'openrouter' : 'demo'));
