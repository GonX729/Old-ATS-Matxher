import { route } from '@/lib/server/http';
import { getVersionFile } from '@/lib/server/applications';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const GET = route(async ({ user, params }) => {
  const f = await getVersionFile(user.id, params.id, params.format);
  return new Response(f.body, { headers: {
    'content-type': f.contentType,
    'content-disposition': `attachment; filename="${f.filename.replace(/"/g, '')}"`,
    'cache-control': 'private, no-store',
  } });
});
