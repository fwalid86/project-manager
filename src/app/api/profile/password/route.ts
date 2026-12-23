import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { hashPassword, requireAuth, verifyPassword } from '@/server/auth';
import { parseJsonBody, serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Kata sandi saat ini wajib diisi.').max(128),
  newPassword: z.string().min(8, 'Kata sandi baru minimal 8 karakter.').max(128),
});

export async function POST(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'profile.edit');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = passwordChangeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Kata sandi tidak valid.' },
        { status: 400 },
      );
    }

    const userId = auth.ctx.user.id;
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as
      | { password_hash: string | null }
      | undefined;
    if (!row || !verifyPassword(parsed.data.currentPassword, row.password_hash)) {
      return NextResponse.json({ error: 'Kata sandi saat ini tidak cocok.' }, { status: 400 });
    }

    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json(
        { error: 'Kata sandi baru harus berbeda dari kata sandi saat ini.' },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const nextHash = hashPassword(parsed.data.newPassword);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(nextHash, now, userId);

    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(userId, auth.ctx.sessionId);

    writeAuditLog({
      actorUserId: userId,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'profile.password_change',
      targetType: 'user',
      targetId: userId,
      details: 'Mengubah kata sandi akun dan mencabut sesi perangkat lain.',
      severity: 'warning',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
