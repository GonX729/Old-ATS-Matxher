// Test-only LLM client: replays scripted raw responses. Never used to fake a live result in the UI.
export function createFixtureClient(responses) {
  const queue = [...responses];
  const calls = [];
  return {
    name: 'fixture',
    calls,
    async complete(req) {
      calls.push(req);
      const next = queue.shift();
      if (next === undefined) throw new Error('Fixture client exhausted');
      if (next instanceof Error) throw next;
      return { content: typeof next === 'string' ? next : JSON.stringify(next), model: 'fixture-model', usage: null };
    },
  };
}
