import { route, json } from '@/lib/server/http';
import { checkPdf } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const maxDuration = 60;
export const POST = route(async ({ user, params }) => json(await checkPdf(user.id, params.id)));
