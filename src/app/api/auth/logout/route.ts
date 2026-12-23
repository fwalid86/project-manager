import { NextResponse } from 'next/server';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { clearSessionCookie, resolveSessionContext } from '@/server/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  initSchema();
  const ctx = resolveSessionContext(req);
  if (ctx) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(ctx.sessionId);
    writeAuditLog({
      actorUserId: ctx.user.id,
      actorName: ctx.user.name,
      actorEmail: ctx.user.email,
      action: 'user.logout',
      targetType: 'session',
      targetId: ctx.sessionId,
      details: 'Keluar dari sesi dashboard.',
      severity: 'info',
    });
  }
  const res = NextResponse.json({ ok: true });
  clearSessionCookie(res);
  return res;
}
