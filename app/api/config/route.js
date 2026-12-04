import { route, json } from '@/lib/server/http';
import { providerMode } from '@/lib/ai/provider';
import { authProvider } from '@/lib/auth/magic';
export const dynamic = 'force-dynamic';
export const GET = route(async () => json({ aiMode: providerMode(), authProvider: authProvider() }), { auth: false });
