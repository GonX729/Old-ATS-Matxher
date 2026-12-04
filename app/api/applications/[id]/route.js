import { route, json } from '@/lib/server/http';
import { getApplication, deleteApplication } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = route(async ({ user, params }) => json(await getApplication(user.id, params.id)));
export const DELETE = route(async ({ user, params }) => json(await deleteApplication(user.id, params.id)));
