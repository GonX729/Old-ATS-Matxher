import { route, json } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
export const GET = route(async ({ user }) => json({ user }), { auth: false });
