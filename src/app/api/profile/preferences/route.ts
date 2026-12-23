import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const preferencesSchema = z.object({
  theme: z.enum(['light', 'dark']),
  timezone: z.enum(['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC']),
  notifyEmail: z.boolean(),
  notifySecurity: z.boolean(),
});

export async function PATCH(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'profile.edit');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = preferencesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Preferensi akun tidak valid.' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const userId = auth.ctx.user.id;
    db.prepare(`
      UPDATE users
      SET theme = ?, timezone = ?, notify_email = ?, notify_security = ?, updated_at = ?
      WHERE id = ?
    `).run(
      parsed.data.theme,
      parsed.data.timezone,
      parsed.data.notifyEmail ? 1 : 0,
      parsed.data.notifySecurity ? 1 : 0,
      now,
      userId,
    );

    return NextResponse.json({ user: loadFullUserResponse(userId) });
  } catch (err) {
    return serverError(err);
  }
}
