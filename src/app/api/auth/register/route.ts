import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, newId, writeAuditLog } from '@/server/db';
import { createSession, hashPassword, setSessionCookie } from '@/server/auth';
import { checkRateLimit, getClientIp, getTotalUserCount, loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { normalizeEmail } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80),
  email: z.string().trim().email('Format email tidak valid.').max(160),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
  department: z.string().trim().max(60).optional(),
});

export async function POST(req: Request) {
  try {
    initSchema();
    if (!checkRateLimit(`register:${getClientIp(req)}`, 15)) {
      return NextResponse.json(
        { error: 'Terlalu banyak percobaan pendaftaran. Silakan tunggu.' },
        { status: 429 },
      );
    }

    if (getTotalUserCount() === 0) {
      return NextResponse.json(
        { error: 'Silakan selesaikan pengaturan akun Administrator pertama terlebih dahulu.' },
        { status: 400 },
      );
    }

    const body = await parseJsonBody(req);
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.' },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return NextResponse.json({ error: 'Email tersebut sudah terdaftar.' }, { status: 409 });
    }

    const defaultRole = db.prepare('SELECT id FROM roles WHERE slug = ?').get('pengamat') as { id: string } | undefined;
    if (!defaultRole) {
      return NextResponse.json({ error: 'Peran default sistem tidak tersedia.' }, { status: 500 });
    }

    const userId = newId('usr');
    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);

    db.prepare(`
      INSERT INTO users (
        id, name, email, password_hash, role_id, status, department, job_title,
        phone, bio, avatar_url, theme, timezone, notify_email, notify_security,
        created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, 'Anggota Baru', '', '', '', 'light', 'Asia/Jakarta', 1, 1, ?, ?, ?)
    `).run(
      userId,
      parsed.data.name,
      email,
      passwordHash,
      defaultRole.id,
      parsed.data.department?.trim() || 'Umum',
      now,
      now,
      now,
    );

    const session = createSession({
      userId,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    writeAuditLog({
      actorUserId: userId,
      actorName: parsed.data.name,
      actorEmail: email,
      action: 'user.register',
      targetType: 'user',
      targetId: userId,
      details: 'Mendaftarkan akun baru dengan peran default Pengamat.',
      severity: 'info',
    });

    const res = NextResponse.json(
      {
        token: session.token,
        user: loadFullUserResponse(userId),
      },
      { status: 201 },
    );
    setSessionCookie(res, session.token);
    return res;
  } catch (err) {
    return serverError(err);
  }
}
