import { withUser } from '../db/index.js';
import { ProfileSchema, emptyProfile, indexEvidence } from '../resume/schema.js';
import { HttpError } from './errors.js';

export async function getProfile(uid) {
  return withUser(uid, async (c) => {
    const r = await c.query('select data, revision, updated_at from profiles where user_id = $1', [uid]);
    if (!r.rowCount) return { data: emptyProfile(), revision: 0, exists: false };
    return { data: ProfileSchema.parse(r.rows[0].data), revision: r.rows[0].revision, updatedAt: r.rows[0].updated_at, exists: true };
  });
}

export function validateProfile(data) {
  const parsed = ProfileSchema.safeParse(data);
  if (!parsed.success) throw new HttpError(400, 'Some profile fields are invalid.', { issues: parsed.error.issues.slice(0, 10).map((i) => ({ path: i.path.join('.'), message: i.message })) });
  const ids = [];
  const p = parsed.data;
  for (const list of [p.education, p.experience, p.projects, p.skills, p.certifications, p.achievements, p.contact.links]) for (const e of list) ids.push(e.id);
  for (const x of p.experience) x.bullets.forEach((b) => ids.push(b.id));
  for (const x of p.projects) x.contributions.forEach((b) => ids.push(b.id));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Profile entries must have unique IDs.');
  return p;
}

/** Saves a new revision. expectedRevision guards against overwriting a newer save. */
export async function saveProfile(uid, data, expectedRevision, client = null) {
  const p = validateProfile(data);
  const run = async (c) => {
    const cur = await c.query('select revision from profiles where user_id = $1 for update', [uid]);
    const current = cur.rowCount ? cur.rows[0].revision : 0;
    if (expectedRevision != null && Number(expectedRevision) !== current) throw new HttpError(409, 'Your profile was changed in another tab. Reload to see the latest version.', { revision: current });
    const next = current + 1;
    if (cur.rowCount) await c.query('update profiles set data = $2, revision = $3, updated_at = now() where user_id = $1', [uid, p, next]);
    else await c.query('insert into profiles(user_id, data, revision) values ($1, $2, $3)', [uid, p, next]);
    await c.query('insert into profile_revisions(user_id, revision, data) values ($1, $2, $3)', [uid, next, p]);
    return { data: p, revision: next };
  };
  return client ? run(client) : withUser(uid, run);
}

/** Adds a confirmed answer as a contribution/bullet on a profile entry (new revision). */
export async function addEvidenceToProfile(uid, entryId, evidence, client) {
  const r = await client.query('select data, revision from profiles where user_id = $1 for update', [uid]);
  if (!r.rowCount) throw new HttpError(400, 'Create your profile first.');
  const data = ProfileSchema.parse(r.rows[0].data);
  const pr = data.projects.find((e) => e.id === entryId);
  const ex = data.experience.find((e) => e.id === entryId);
  if (pr) pr.contributions.push(evidence);
  else if (ex) ex.bullets.push(evidence);
  else throw new HttpError(400, 'Choose a project or experience for this answer.');
  return saveProfile(uid, data, r.rows[0].revision, client);
}

export async function deleteAllData(uid) {
  return withUser(uid, async (c) => {
    // resume_versions/applications cascade from jobs; delete explicitly for clarity.
    await c.query('delete from resume_versions where user_id = $1', [uid]);
    await c.query('delete from applications where user_id = $1', [uid]);
    await c.query('delete from jobs where user_id = $1', [uid]);
    await c.query('delete from profile_revisions where user_id = $1', [uid]);
    await c.query('delete from profiles where user_id = $1', [uid]);
    return { ok: true };
  });
}

export { indexEvidence };
