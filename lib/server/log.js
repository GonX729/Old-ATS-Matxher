// Structured logs. Never pass resume text, contact details or prompts here.
export function log(event, fields = {}) {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return;
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...fields }));
}
