import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { createSession, setSessionCookie, verifyPassword } from '@/server/auth';
import { checkRateLimit, getClientIp, loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { normalizeEmail } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid.').max(160),
  password: z.string().min(1, 'Kata sandi wajib diisi.').max(128),
});

export async function POST(req: Request) {
  try {
    initSchema();
    if (!checkRateLimit(`login:${getClientIp(req)}`, 20)) {
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan masuk. Coba lagi dalam 1 menit.' },
        { status: 429 },
      );
    }

    const body = await parseJsonBody(req);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Email atau kata sandi tidak valid.' },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const row = db
      .prepare('SELECT id, name, email, password_hash, status FROM users WHERE email = ?')
      .get(email) as { id: string; name: string; email: string; password_hash: string | null; status: string } | undefined;

    if (!row || !verifyPassword(parsed.data.password, row.password_hash)) {
      return NextResponse.json({ error: 'Email atau kata sandi salah.' }, { status: 401 });
    }

    if (row.status !== 'active') {
      const label = row.status === 'suspended' ? 'ditangguhkan' : 'dinonaktifkan';
      return NextResponse.json(
        { error: `Akun Anda saat ini ${label}. Hubungi Administrator.` },
        { status: 403 },
      );
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, row.id);

    const session = createSession({
      userId: row.id,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    writeAuditLog({
      actorUserId: row.id,
      actorName: row.name,
      actorEmail: row.email,
      action: 'user.login',
      targetType: 'session',
      targetId: session.sessionId,
      details: 'Berhasil masuk ke dashboard.',
      severity: 'info',
    });

    const res = NextResponse.json({
      token: session.token,
      user: loadFullUserResponse(row.id),
    });
    setSessionCookie(res, session.token);
    return res;
  } catch (err) {
    return serverError(err);
  }
}
