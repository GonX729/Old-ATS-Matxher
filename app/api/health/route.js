import { NextResponse } from 'next/server';
import { getPool } from '@/lib/db/index';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ ok: false, db: 'unconfigured' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
  try {
    await getPool().query('select 1');
    return NextResponse.json({ ok: true, db: 'ok' }, { status: 200, headers: { 'cache-control': 'no-store' } });
  } catch {
    return NextResponse.json({ ok: false, db: 'error' }, { status: 503, headers: { 'cache-control': 'no-store' } });
  }
}
