import { detectTerms } from './lexicon.js';

const CATALOG = [
  {
    keys: ['react', 'next', 'nextjs', 'frontend', 'javascript', 'typescript', 'html', 'css', 'tailwind'],
    course: 'Meta Front-End Developer / Full-Stack Open (Helsinki) — React, TypeScript & modern UI',
    project: 'Build a responsive Task & Analytics Dashboard using React/Next.js + TypeScript with local persistence and unit tests.',
  },
  {
    keys: ['node', 'express', 'backend', 'api', 'rest', 'graphql', 'server'],
    course: 'Node.js, Express & REST API Design (freeCodeCamp / The Odin Project)',
    project: 'Build a Rate-Limited REST API with JWT authentication, input validation, and automated integration tests.',
  },
  {
    keys: ['sql', 'postgres', 'postgresql', 'mysql', 'database', 'mongodb', 'prisma'],
    course: 'PostgreSQL for Everybody / SQLBolt Interactive Track',
    project: 'Design a normalized relational schema (users, orders, audit logs) with indexed queries and migration scripts.',
  },
  {
    keys: ['python', 'django', 'flask', 'fastapi', 'pandas', 'numpy'],
    course: 'CS50P (Harvard) / FastAPI Official Tutorial',
    project: 'Build a FastAPI microservice with automated pytest suite and CSV/JSON data processing pipeline.',
  },
  {
    keys: ['java', 'spring', 'springboot', 'oop'],
    course: 'Java Programming & Spring Boot Essentials (JetBrains Academy / Spring Guides)',
    project: 'Build a Spring Boot CRUD service with role-based auth, layered architecture, and JUnit tests.',
  },
  {
    keys: ['docker', 'kubernetes', 'aws', 'cloud', 'ci', 'cd', 'devops', 'linux', 'git'],
    course: 'AWS Cloud Practitioner Essentials & Docker Getting Started Guide',
    project: 'Containerize a full-stack app with Docker Compose and add a GitHub Actions CI pipeline that runs tests on every push.',
  },
  {
    keys: ['ml', 'machine learning', 'ai', 'llm', 'data', 'tensorflow', 'pytorch', 'scikit'],
    course: 'Andrew Ng Machine Learning Specialization / fast.ai Practical Deep Learning',
    project: 'Train and evaluate a classification/NLP model with a clean FastAPI/Streamlit demo and documented metrics.',
  },
  {
    keys: ['test', 'testing', 'jest', 'vitest', 'cypress', 'playwright', 'qa'],
    course: 'Test Automation University — Unit & End-to-End Testing',
    project: 'Add unit + end-to-end Playwright test coverage with CI reporting to an existing web project.',
  },
];

/**
 * Suggests courses & projects matched to missing job skills (especially helpful for freshers).
 */
export function recommendCoursesAndProjects(profile, job, eligibility = []) {
  const isFresher = (profile?.experience?.length || 0) === 0;
  const reqs = job?.requirements || [];
  const missingIds = new Set(
    (eligibility || [])
      .filter((e) => e.status === 'no_evidence' || e.status === 'needs_confirmation')
      .map((e) => e.requirementId)
  );

  const targetText = reqs
    .filter((r) => missingIds.size === 0 || missingIds.has(r.id))
    .map((r) => `${r.label} ${r.quote}`)
    .join(' ')
    .toLowerCase();

  const terms = new Set(detectTerms(targetText).map((t) => t.toLowerCase()));
  const matched = [];

  for (const item of CATALOG) {
    const hit = item.keys.find((k) => terms.has(k) || targetText.includes(k));
    if (hit) matched.push({ skill: hit, course: item.course, project: item.project });
    if (matched.length >= 4) break;
  }

  if (matched.length === 0 && (isFresher || reqs.length > 0)) {
    matched.push({
      skill: job?.title || 'Core Role Skills',
      course: 'CS50x / Full-Stack Open + Git & System Design Basics',
      project: `Build a deployed end-to-end capstone project tailored to "${job?.title || 'your target role'}" with README, tests, and live demo.`,
    });
  }

  return {
    isFresher,
    items: matched,
  };
}
