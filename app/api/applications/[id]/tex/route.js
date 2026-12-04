import { NextResponse } from 'next/server';
import { route } from '@/lib/server/http';
import { getApplicationTex } from '@/lib/server/applications';

export const runtime = 'nodejs';

export const GET = route(async ({ user, params }) => {
  const f = await getApplicationTex(user.id, params.id);
  return new NextResponse(f.body, {
    headers: {
      'content-type': f.contentType,
      'content-disposition': `attachment; filename="${f.filename.replace(/"/g, '')}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
});
