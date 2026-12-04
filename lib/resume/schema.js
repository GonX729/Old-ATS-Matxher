// Shared structured formats: the candidate's master profile (source of truth for
// facts) and the rendered resume document (what the preview, PDF and .tex share).
import { z } from 'zod';

const id = z.string().min(1).max(64);
const text = (max = 600) => z.string().trim().max(max);
const optText = (max = 200) => z.string().trim().max(max).optional().default('');

export const LinkSchema = z.object({
  id,
  label: text(40),
  url: text(300),
});

export const BulletSchema = z.object({ id, text: text(600).min(1) });

export const EducationSchema = z.object({
  id,
  institution: text(160).min(1),
  degree: optText(120), // e.g. "B.Tech"
  field: optText(120), // e.g. "Computer Science and Engineering"
  location: optText(80),
  startYear: optText(10),
  endYear: optText(10), // graduation year (expected or completed)
  status: z.enum(['completed', 'expected', 'unknown']).default('unknown'),
  score: optText(40), // "8.4 CGPA" / "86%"
  coursework: z.array(text(80)).max(30).default([]),
});

// Internships, paid employment, freelance, volunteering. Kind is shown to the reader.
export const ExperienceSchema = z.object({
  id,
  kind: z.enum(['internship', 'employment', 'freelance', 'volunteer']),
  organization: text(160).min(1),
  title: text(160).min(1),
  location: optText(80),
  start: optText(20),
  end: optText(20),
  bullets: z.array(BulletSchema).max(12).default([]),
});

// Projects: the overall goal (summary) is kept apart from what the candidate did.
export const ProjectSchema = z.object({
  id,
  kind: z.enum(['personal', 'academic', 'team', 'hackathon', 'open-source', 'coursework']),
  title: text(160).min(1),
  url: optText(300),
  tech: z.array(text(60)).max(30).default([]),
  summary: optText(400), // what the project is / team goal
  role: optText(120), // e.g. "Solo", "Backend (team of 4)"
  date: optText(30),
  contributions: z.array(BulletSchema).max(12).default([]),
});

export const SkillSchema = z.object({ id, name: text(60).min(1), category: optText(40) });
export const CertificationSchema = z.object({ id, name: text(160).min(1), issuer: optText(120), date: optText(30), url: optText(300) });
export const AchievementSchema = z.object({ id, text: text(400).min(1) });

export const ContactSchema = z.object({
  name: text(100).default(''),
  email: optText(120),
  phone: optText(40),
  location: optText(80),
  links: z.array(LinkSchema).max(8).default([]),
});

export const ProfileSchema = z.object({
  contact: ContactSchema.prefault({}),
  education: z.array(EducationSchema).max(8).default([]),
  experience: z.array(ExperienceSchema).max(20).default([]),
  projects: z.array(ProjectSchema).max(30).default([]),
  skills: z.array(SkillSchema).max(80).default([]),
  certifications: z.array(CertificationSchema).max(20).default([]),
  achievements: z.array(AchievementSchema).max(20).default([]),
});

export const emptyProfile = () => ProfileSchema.parse({});

// ---- Resume document (renderer input) ----
export const ResumeItemSchema = z.object({
  id,
  title: z.string(), // left, bold
  subtitle: z.string().default(''), // left, second line (italic)
  meta: z.string().default(''), // right, dates
  metaRight2: z.string().default(''), // right, second line (location)
  url: z.string().default(''),
  bullets: z.array(BulletSchema).default([]),
});

export const ResumeSectionSchema = z.object({
  key: z.enum(['education', 'experience', 'projects', 'skills', 'certifications', 'achievements']),
  title: z.string(),
  items: z.array(ResumeItemSchema).default([]),
  lines: z.array(z.object({ label: z.string(), text: z.string() })).default([]), // skills
});

export const ResumeDocSchema = z.object({
  contact: ContactSchema,
  sections: z.array(ResumeSectionSchema),
});

export const SECTION_KEYS = ['education', 'experience', 'projects', 'skills', 'certifications', 'achievements'];
export const SECTION_TITLES = {
  education: 'Education',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Technical Skills',
  certifications: 'Certifications',
  achievements: 'Achievements',
};

export function newId(prefix) {
  return `${prefix}_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
}

/** Every evidence ID in a profile mapped to { kind, entry, parent, text }. */
export function indexEvidence(profile) {
  const map = new Map();
  for (const e of profile.education) {
    map.set(e.id, { kind: 'education', entry: e, text: [e.degree, e.field, e.institution, e.score, ...(e.coursework || [])].filter(Boolean).join(' · ') });
  }
  for (const x of profile.experience) {
    map.set(x.id, { kind: 'experience', entry: x, text: `${x.title} (${x.kind}) at ${x.organization}` });
    for (const b of x.bullets) map.set(b.id, { kind: 'experience_bullet', entry: b, parent: x, text: b.text });
  }
  for (const p of profile.projects) {
    map.set(p.id, { kind: 'project', entry: p, text: [p.title, p.summary, p.tech.length ? `Tech: ${p.tech.join(', ')}` : ''].filter(Boolean).join(' — ') });
    for (const c of p.contributions) map.set(c.id, { kind: 'project_contribution', entry: c, parent: p, text: c.text });
  }
  for (const s of profile.skills) map.set(s.id, { kind: 'skill', entry: s, text: s.name });
  for (const c of profile.certifications) map.set(c.id, { kind: 'certification', entry: c, text: [c.name, c.issuer].filter(Boolean).join(', ') });
  for (const a of profile.achievements) map.set(a.id, { kind: 'achievement', entry: a, text: a.text });
  return map;
}
