import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { isSafeImageUrl } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nama lengkap minimal 2 karakter.').max(80),
  department: z.string().trim().max(60).default('Umum'),
  jobTitle: z.string().trim().max(80).default('Anggota Tim'),
  phone: z.string().trim().max(32).default(''),
  bio: z.string().trim().max(320).default(''),
  avatarUrl: z
    .string()
    .trim()
    .max(300)
    .refine((val) => isSafeImageUrl(val), 'URL avatar tidak valid atau tidak diizinkan.')
    .default(''),
});

export async function GET(req: Request) {
  initSchema();
  const auth = requireAuth(req);
  if (auth.error) return auth.error;
  return NextResponse.json({ user: loadFullUserResponse(auth.ctx.user.id) });
}

export async function PATCH(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'profile.edit');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = profileUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data profil tidak valid.' },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const userId = auth.ctx.user.id;
    db.prepare(`
      UPDATE users
      SET name = ?, department = ?, job_title = ?, phone = ?, bio = ?, avatar_url = ?, updated_at = ?
      WHERE id = ?
    `).run(
      parsed.data.name,
      parsed.data.department || 'Umum',
      parsed.data.jobTitle || 'Anggota Tim',
      parsed.data.phone || '',
      parsed.data.bio || '',
      parsed.data.avatarUrl || '',
      now,
      userId,
    );

    writeAuditLog({
      actorUserId: userId,
      actorName: parsed.data.name,
      actorEmail: auth.ctx.user.email,
      action: 'profile.update',
      targetType: 'user',
      targetId: userId,
      details: 'Memperbarui informasi profil pribadi.',
      severity: 'info',
    });

    return NextResponse.json({ user: loadFullUserResponse(userId) });
  } catch (err) {
    return serverError(err);
  }
}
