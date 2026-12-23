import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, newId, writeAuditLog } from '@/server/db';
import { hashPassword, requireAuth } from '@/server/auth';
import { loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { normalizeEmail } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(80),
  email: z.string().trim().email('Format email tidak valid.').max(160),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter.').max(128),
  roleId: z.string().trim().min(1),
  status: z.enum(['active', 'inactive', 'suspended']).default('active'),
  department: z.string().trim().max(60).default('Umum'),
  jobTitle: z.string().trim().max(80).default('Anggota Tim'),
  phone: z.string().trim().max(32).default(''),
});

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'users.read');
    if (auth.error) return auth.error;

    const url = new URL(req.url);
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const roleFilter = (url.searchParams.get('role') || '').trim();
    const statusFilter = (url.searchParams.get('status') || '').trim();

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR LOWER(u.department) LIKE ? OR LOWER(u.job_title) LIKE ?)');
      params.push(like, like, like, like);
    }
    if (roleFilter && roleFilter !== 'all') {
      clauses.push('r.slug = ?');
      params.push(roleFilter);
    }
    if (statusFilter && statusFilter !== 'all' && ['active', 'inactive', 'suspended'].includes(statusFilter)) {
      clauses.push('u.status = ?');
      params.push(statusFilter);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const users = db
      .prepare(`
        SELECT
          u.id, u.name, u.email, u.role_id as roleId, r.slug as roleSlug, r.name as roleName,
          u.status, u.department, u.job_title as jobTitle, u.phone, u.bio,
          u.avatar_url as avatarUrl,
          CASE WHEN u.password_hash IS NOT NULL THEN 1 ELSE 0 END as hasPassword,
          u.created_at as createdAt, u.updated_at as updatedAt, u.last_login_at as lastLoginAt
        FROM users u
        JOIN roles r ON r.id = u.role_id
        ${whereSql}
        ORDER BY u.created_at DESC
      `)
      .all(...params)
      .map((u) => ({
        ...(u as Record<string, unknown>),
        hasPassword: Boolean((u as Record<string, unknown>).hasPassword),
      }));

    return NextResponse.json({ users });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'users.create');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data pengguna tidak valid.' },
        { status: 400 },
      );
    }

    const email = normalizeEmail(parsed.data.email);
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return NextResponse.json({ error: 'Email sudah digunakan oleh pengguna lain.' }, { status: 409 });
    }

    const role = db.prepare('SELECT id, slug, name FROM roles WHERE id = ?').get(parsed.data.roleId) as
      | { id: string; slug: string; name: string }
      | undefined;
    if (!role) {
      return NextResponse.json({ error: 'Peran yang dipilih tidak valid.' }, { status: 400 });
    }

    if (role.slug === 'admin' && !auth.ctx.user.permissions.includes('roles.manage')) {
      return NextResponse.json(
        { error: 'Hanya Administrator yang dapat menetapkan peran Administrator.' },
        { status: 403 },
      );
    }

    const userId = newId('usr');
    const now = new Date().toISOString();
    const passwordHash = hashPassword(parsed.data.password);

    db.prepare(`
      INSERT INTO users (
        id, name, email, password_hash, role_id, status, department, job_title,
        phone, bio, avatar_url, theme, timezone, notify_email, notify_security,
        created_at, updated_at, last_login_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', 'light', 'Asia/Jakarta', 1, 1, ?, ?, NULL)
    `).run(
      userId,
      parsed.data.name,
      email,
      passwordHash,
      role.id,
      parsed.data.status,
      parsed.data.department || 'Umum',
      parsed.data.jobTitle || 'Anggota Tim',
      parsed.data.phone || '',
      now,
      now,
    );

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'user.create',
      targetType: 'user',
      targetId: userId,
      details: `Menambahkan pengguna ${parsed.data.name} (${email}) dengan peran ${role.name}.`,
      severity: 'info',
    });

    return NextResponse.json(
      {
        user: {
          ...loadFullUserResponse(userId),
          hasPassword: true,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return serverError(err);
  }
}
