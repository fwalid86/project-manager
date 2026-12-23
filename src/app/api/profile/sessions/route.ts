import { NextResponse } from 'next/server';
import { db, initSchema } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req);
    if (auth.error) return auth.error;

    const now = new Date().toISOString();
    const rows = db
      .prepare(`
        SELECT id, device_label as deviceLabel, ip_address as ipAddress,
               created_at as createdAt, last_seen_at as lastSeenAt, expires_at as expiresAt
        FROM sessions
        WHERE user_id = ? AND expires_at > ?
        ORDER BY last_seen_at DESC
      `)
      .all(auth.ctx.user.id, now) as Array<Record<string, unknown>>;

    return NextResponse.json({
      sessions: rows.map((s) => ({
        ...s,
        isCurrent: String(s.id) === auth.ctx.sessionId,
      })),
    });
  } catch (err) {
    return serverError(err);
  }
}
