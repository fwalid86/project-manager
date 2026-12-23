import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AVATAR_ASSETS, db, initSchema, newId, seedInitialTeamIfRequested, writeAuditLog } from '@/server/db';
import { createSession, hashPassword, setSessionCookie } from '@/server/auth';
import { checkRateLimit, getClientIp, getTotalUserCount, loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { normalizeEmail } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const setupSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80),
  email: z.string().trim().email('Format email tidak valid.').max(160),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
  department: z.string().trim().min(1).max(60).optional(),
  seedSampleTeam: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    initSchema();
    if (!checkRateLimit(`setup:${getClientIp(req)}`, 10)) {
      return NextResponse.json({ error: 'Terlalu banyak percobaan. Silakan tunggu sebentar.' }, { status: 429 });
    }

    if (getTotalUserCount() > 0) {
      return NextResponse.json(
        { error: 'Sistem sudah diinisialisasi. Silakan masuk menggunakan akun Anda.' },
        { status: 409 },
      );
    }

    const body = await parseJsonBody(req);
    const parsed = setupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data pendaftaran admin tidak valid.' },
        { status: 400 },
      );
    }

    const adminRole = db.prepare('SELECT id FROM roles WHERE slug = ?').get('admin') as { id: string } | undefined;
    if (!adminRole) {
      return NextResponse.json({ error: 'Peran Administrator tidak ditemukan di basis data.' }, { status: 500 });
    }

    const now = new Date().toISOString();
    const userId = newId('usr');
    const email = normalizeEmail(parsed.data.email);
    const passwordHash = hashPassword(parsed.data.password);

    try {
      const setupTx = db.transaction(() => {
        if (getTotalUserCount() > 0) {
          throw new Error('ALREADY_INITIALIZED');
        }
        db.prepare(`
          INSERT INTO users (
            id, name, email, password_hash, role_id, status, department, job_title,
            phone, bio, avatar_url, theme, timezone, notify_email, notify_security,
            created_at, updated_at, last_login_at
          ) VALUES (?, ?, ?, ?, ?, 'active', ?, 'Administrator Sistem', '', 'Pengelola utama ruang kerja Karsa.', ?, 'light', 'Asia/Jakarta', 1, 1, ?, ?, ?)
        `).run(
          userId,
          parsed.data.name,
          email,
          passwordHash,
          adminRole.id,
          parsed.data.department || 'Teknologi & Infrastruktur',
          AVATAR_ASSETS.admin,
          now,
          now,
          now,
        );
      });
      setupTx();
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_INITIALIZED') {
        return NextResponse.json({ error: 'Sistem sudah diinisialisasi.' }, { status: 409 });
      }
      throw err;
    }

    if (parsed.data.seedSampleTeam !== false) {
      seedInitialTeamIfRequested({ id: userId, name: parsed.data.name, email });
    } else {
      writeAuditLog({
        actorUserId: userId,
        actorName: parsed.data.name,
        actorEmail: email,
        action: 'system.setup',
        targetType: 'system',
        details: 'Menginisialisasi ruang kerja Karsa dan akun Administrator utama.',
        severity: 'info',
      });
    }

    const session = createSession({
      userId,
      userAgent: req.headers.get('user-agent'),
      ipAddress: getClientIp(req),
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
