import { route, json } from '@/lib/server/http';
import { generate } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const maxDuration = 120;
export const POST = route(async ({ user, params }) => json(await generate(user.id, params.id)));
