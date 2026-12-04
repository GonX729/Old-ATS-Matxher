// Technology/concept lexicon used for deterministic evidence checks.
// implies: using A necessarily means using B (Express.js ⇒ Node.js).
// related: A is adjacent to B, which is a reason to ASK, never to claim.

const L = [
  ['JavaScript', ['javascript', 'js', 'es6', 'es6+', 'ecmascript'], [], []],
  ['TypeScript', ['typescript', 'ts'], ['JavaScript'], []],
  ['Python', ['python'], [], []],
  ['Java', ['java'], [], ['Spring Boot']],
  ['C++', ['c++', 'cpp'], [], []],
  ['C#', ['c#', '.net', 'dotnet'], [], []],
  ['Go', ['golang'], [], []],
  ['Rust', ['rust'], [], []],
  ['Kotlin', ['kotlin'], [], []],
  ['PHP', ['php'], [], []],
  ['Node.js', ['node.js', 'nodejs', 'node js', 'node'], ['JavaScript'], ['Express.js', 'REST API']],
  ['Express.js', ['express.js', 'expressjs', 'express'], ['Node.js'], ['REST API']],
  ['NestJS', ['nestjs', 'nest.js'], ['Node.js', 'TypeScript'], ['REST API']],
  ['Django', ['django'], ['Python'], ['REST API']],
  ['Flask', ['flask'], ['Python'], ['REST API']],
  ['FastAPI', ['fastapi'], ['Python'], ['REST API']],
  ['Spring Boot', ['spring boot', 'spring'], ['Java'], ['REST API']],
  ['React', ['react', 'react.js', 'reactjs'], ['JavaScript'], ['Next.js']],
  ['Next.js', ['next.js', 'nextjs'], ['React'], []],
  ['Vue', ['vue', 'vue.js', 'vuejs'], ['JavaScript'], []],
  ['Angular', ['angular'], ['TypeScript'], []],
  ['React Native', ['react native'], ['React'], []],
  ['Flutter', ['flutter'], [], []],
  ['HTML', ['html', 'html5', 'html & css'], [], []],
  ['CSS', ['css', 'css3', 'css modules', 'html & css'], [], ['Tailwind CSS', 'Responsive design']],
  ['Tailwind CSS', ['tailwind css', 'tailwindcss', 'tailwind'], ['CSS'], []],
  ['Redux', ['redux'], ['React'], []],
  ['PostgreSQL', ['postgresql', 'postgres', 'psql'], ['SQL'], []],
  ['MySQL', ['mysql'], ['SQL'], []],
  ['SQLite', ['sqlite'], ['SQL'], []],
  ['SQL', ['sql', 'sql databases', 'relational database', 'relational databases'], [], []],
  ['MongoDB', ['mongodb', 'mongo', 'mongoose'], [], ['NoSQL']],
  ['NoSQL', ['nosql'], [], []],
  ['Redis', ['redis'], [], []],
  ['Firebase', ['firebase', 'firestore', 'firebase auth'], [], []],
  ['Supabase', ['supabase'], [], []],
  ['GraphQL', ['graphql'], [], []],
  ['REST API', ['rest api', 'rest apis', 'restful', 'restful api', 'restful apis', 'rest'], [], ['Express.js', 'Flask', 'Webhooks', 'n8n', 'Node.js', 'Django', 'FastAPI']],
  ['Webhooks', ['webhook', 'webhooks'], [], ['REST API']],
  ['n8n', ['n8n'], [], ['Webhooks']],
  ['Docker', ['docker', 'dockerfile', 'containers', 'containerization'], [], []],
  ['Kubernetes', ['kubernetes', 'k8s'], [], []],
  ['AWS', ['aws', 'amazon web services'], [], []],
  ['GCP', ['gcp', 'google cloud'], [], []],
  ['Azure', ['azure'], [], []],
  ['Git', ['git'], [], ['GitHub']],
  ['GitHub', ['github'], ['Git'], []],
  ['CI/CD', ['ci/cd', 'github actions', 'continuous integration'], [], []],
  ['Linux', ['linux', 'bash', 'shell scripting'], [], []],
  ['Jest', ['jest'], ['Unit testing'], []],
  ['Mocha', ['mocha'], ['Unit testing'], []],
  ['PyTest', ['pytest'], ['Unit testing', 'Python'], []],
  ['Unit testing', ['unit test', 'unit tests', 'unit testing'], [], ['Jest', 'Mocha', 'PyTest']],
  ['Message queues', ['message queue', 'message queues', 'job queue', 'job queues'], [], ['BullMQ', 'RabbitMQ', 'Kafka']],
  ['BullMQ', ['bullmq', 'bull queue'], ['Message queues'], []],
  ['RabbitMQ', ['rabbitmq'], ['Message queues'], []],
  ['Kafka', ['kafka'], ['Message queues'], []],
  ['Figma', ['figma'], [], []],
  ['Accessibility', ['accessibility', 'accessible', 'wcag', 'a11y'], [], []],
  ['Responsive design', ['responsive', 'media queries', 'mobile-friendly'], [], ['CSS']],
  ['Machine learning', ['machine learning', 'ml model', 'scikit-learn', 'sklearn'], ['Python'], []],
  ['scikit-learn', ['scikit-learn', 'sklearn'], ['Python', 'Machine learning'], []],
  ['TensorFlow', ['tensorflow'], ['Python'], []],
  ['PyTorch', ['pytorch'], ['Python'], []],
  ['Pandas', ['pandas'], ['Python'], []],
  ['OpenAI API', ['openai api', 'openai', 'gpt api'], [], ['LLMs']],
  ['LLMs', ['llm', 'llms', 'large language model', 'large language models', 'generative ai', 'genai'], [], ['OpenAI API']],
  ['Data structures and algorithms', ['data structures', 'algorithms', 'dsa'], [], []],
  ['DBMS', ['dbms'], [], []],
  ['Operating systems', ['operating systems'], [], []],
  ['Computer networks', ['computer networks', 'networking'], [], []],
];

export const TERMS = L.map(([canon, aliases, implies, related]) => ({ canon, aliases, implies, related }));
const BY_CANON = new Map(TERMS.map((t) => [t.canon, t]));
const BOUNDARY_L = '(?<![A-Za-z0-9+#./-])';
const BOUNDARY_R = '(?![A-Za-z0-9+#]|\\.[A-Za-z0-9])';
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Short/ambiguous aliases only count when written in their usual casing.
const CASE_SENSITIVE = new Set(['js', 'ts', 'rest', 'node', 'express', 'spring', 'go', 'rust', 'git', 'java', 'react', 'vue', 'angular', 'accessible', 'responsive', 'networking', 'algorithms', 'containers']);
const patterns = TERMS.map((t) => ({
  canon: t.canon,
  res: [...new Set(t.aliases)].sort((a, b) => b.length - a.length).map((a) => {
    const cs = CASE_SENSITIVE.has(a);
    const src = cs ? a.replace(/^./, (c) => `[${c.toUpperCase()}${c}]`) : esc(a);
    const body = cs && a === 'node' ? 'Node(?:\\.?js)?' : cs ? src : src;
    return new RegExp(`${BOUNDARY_L}${body}${BOUNDARY_R}`, cs ? '' : 'i');
  }),
}));

/** Canonical terms explicitly mentioned in text. */
export function detectTerms(text) {
  const s = String(text || '');
  const found = new Set();
  for (const p of patterns) if (p.res.some((r) => r.test(s))) found.add(p.canon);
  // "Java" inside "JavaScript" is excluded by boundaries; "React Native" also implies React mention.
  return [...found];
}

/** Terms plus everything they transitively imply. */
export function withImplied(terms) {
  const out = new Set(terms);
  const stack = [...terms];
  while (stack.length) {
    const t = BY_CANON.get(stack.pop());
    for (const i of t?.implies || []) if (!out.has(i)) { out.add(i); stack.push(i); }
  }
  return out;
}

export function relatedTo(canon) {
  const t = BY_CANON.get(canon);
  const rel = new Set(t?.related || []);
  for (const o of TERMS) if (o.related.includes(canon)) rel.add(o.canon);
  // A more specific tool that implies this concept is direct evidence, not "related".
  return [...rel];
}

export function getTerm(canon) { return BY_CANON.get(canon); }

/** The exact substring in `text` that names `canon`, or null. */
export function findAlias(text, canon) {
  const p = patterns.find((x) => x.canon === canon);
  for (const r of p?.res || []) { const m = String(text).match(r); if (m) return m[0]; }
  return null;
}
