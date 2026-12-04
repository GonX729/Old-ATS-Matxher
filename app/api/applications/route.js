import { route, json, readJson } from '@/lib/server/http';
import { listApplications, createApplication } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export const GET = route(async ({ user }) => json({ applications: await listApplications(user.id) }));
export const POST = route(async ({ req, user }) => json(await createApplication(user.id, await readJson(req, 128 * 1024))));
