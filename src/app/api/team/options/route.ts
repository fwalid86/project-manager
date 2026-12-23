import { NextResponse } from 'next/server';
import { db, initSchema } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { serverError, type TeamMemberRow } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req);
    if (auth.error) return auth.error;

    const perms = auth.ctx.user.permissions;
    if (!perms.includes('workspaces.read') && !perms.includes('projects.manage') && !perms.includes('users.read')) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin untuk melihat daftar anggota tim.' },
        { status: 403 },
      );
    }

    const members = db
      .prepare(`
        SELECT id, name, email, department, job_title as jobTitle, avatar_url as avatarUrl, status
        FROM users
        ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END ASC, name ASC
      `)
      .all() as TeamMemberRow[];

    return NextResponse.json({ members });
  } catch (err) {
    return serverError(err);
  }
}
