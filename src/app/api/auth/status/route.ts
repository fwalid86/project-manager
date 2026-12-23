import { NextResponse } from 'next/server';
import { resolveSessionContext } from '@/server/auth';
import { getTotalUserCount } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const initialized = getTotalUserCount() > 0;
  const ctx = resolveSessionContext(req);
  return NextResponse.json({
    initialized,
    authenticated: Boolean(ctx),
    user: ctx ? ctx.user : null,
  });
}
