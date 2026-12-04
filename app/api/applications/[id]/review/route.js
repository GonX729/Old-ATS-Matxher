import { route, json, readJson } from '@/lib/server/http';
import { updateReview } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const PATCH = route(async ({ req, user, params }) => json(await updateReview(user.id, params.id, await readJson(req, 256 * 1024))));
