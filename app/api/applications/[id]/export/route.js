import { route, json } from '@/lib/server/http';
import { exportVersion } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const maxDuration = 60;
export const POST = route(async ({ user, params }) => json(await exportVersion(user.id, params.id)));
