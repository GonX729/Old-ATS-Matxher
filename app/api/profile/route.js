import { route, json, readJson } from '@/lib/server/http';
import { getProfile, saveProfile, deleteAllData } from '@/lib/server/profile';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = route(async ({ user }) => json(await getProfile(user.id)));
export const PUT = route(async ({ req, user }) => {
  const body = await readJson(req, 512 * 1024);
  return json(await saveProfile(user.id, body.data, body.revision));
});
export const DELETE = route(async ({ user }) => json(await deleteAllData(user.id)));
