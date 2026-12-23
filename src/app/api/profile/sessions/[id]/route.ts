import { NextResponse } from 'next/server';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { clearSessionCookie, requireAuth } from '@/server/auth';
import { serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req);
    if (auth.error) return auth.error;

    const { id: sessionId } = await context.params;
    const owned = db
      .prepare('SELECT id FROM sessions WHERE id = ? AND user_id = ?')
      .get(sessionId, auth.ctx.user.id) as { id: string } | undefined;

    if (!owned) {
      return NextResponse.json({ error: 'Sesi tidak ditemukan.' }, { status: 404 });
    }

    db.prepare('DELETE FROM sessions WHERE id = ? AND user_id = ?').run(sessionId, auth.ctx.user.id);
    const revokedCurrent = sessionId === auth.ctx.sessionId;

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'session.revoke',
      targetType: 'session',
      targetId: sessionId,
      details: revokedCurrent ? 'Mencabut sesi perangkat saat ini.' : 'Mencabut sesi perangkat lain.',
      severity: 'info',
    });

    const res = NextResponse.json({ ok: true, revokedCurrent });
    if (revokedCurrent) {
      clearSessionCookie(res);
    }
    return res;
  } catch (err) {
    return serverError(err);
  }
}
