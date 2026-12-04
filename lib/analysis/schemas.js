import { z } from 'zod';

export const REQ_CATEGORIES = ['eligibility', 'required', 'responsibility', 'preferred', 'unclear'];
export const ELIGIBILITY_TYPES = ['graduation_year', 'degree', 'location', 'availability', 'work_authorization', 'other'];

export const RequirementSchema = z.object({
  id: z.string(),
  category: z.enum(REQ_CATEGORIES),
  label: z.string().min(1).max(120),
  quote: z.string().min(1).max(600), // exact employer wording
  eligibilityType: z.enum(ELIGIBILITY_TYPES).nullable().default(null),
  years: z.array(z.number().int()).default([]), // graduation years accepted, when stated
});

export const JobAnalysisSchema = z.object({
  company: z.string().max(160).default(''),
  title: z.string().max(200).default(''),
  location: z.string().max(160).default(''),
  employmentType: z.string().max(80).default(''),
  requirements: z.array(RequirementSchema).max(60),
});

export const MATCH_STATUS = ['supported', 'needs_confirmation', 'no_evidence'];
export const MatchSchema = z.object({
  requirementId: z.string(),
  status: z.enum(MATCH_STATUS),
  evidenceIds: z.array(z.string()).default([]),
  explanation: z.string().max(400),
});

export const SuggestionSchema = z.object({
  id: z.string(),
  type: z.enum(['rewrite', 'new_bullet']),
  targetEntryId: z.string(), // experience/project the bullet belongs to
  targetBulletId: z.string().nullable(), // bullet being rewritten (null for new bullet)
  originalText: z.string().default(''),
  proposedText: z.string().min(1).max(400),
  evidenceIds: z.array(z.string()).min(1),
  requirementIds: z.array(z.string()).default([]),
  reason: z.string().max(300),
  state: z.enum(['pending', 'accepted', 'rejected']).default('pending'),
  editedText: z.string().nullable().default(null),
  locked: z.boolean().default(false),
  source: z.enum(['ai', 'demo', 'answer']).default('demo'),
});

export const QuestionSchema = z.object({
  id: z.string(),
  question: z.string().max(300),
  requirementIds: z.array(z.string()).default([]),
  entryId: z.string().nullable().default(null),
  status: z.enum(['open', 'answered', 'skipped']).default('open'),
  answer: z.string().max(600).default(''),
  saveToProfile: z.boolean().default(true),
});
