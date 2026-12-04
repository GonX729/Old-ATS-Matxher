import { route, json, readJson } from '@/lib/server/http';
import { answerQuestion } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const POST = route(async ({ req, user, params }) => json(await answerQuestion(user.id, params.id, await readJson(req, 32 * 1024))));
