import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { hashPassword, requireAuth } from '@/server/auth';
import { getActiveAdminCount, loadFullUserResponse, parseJsonBody, serverError } from '@/server/queries';
import { canEditOrDeleteUser } from '@/src/lib/rbac';
import { normalizeEmail } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().email().max(160).optional(),
  roleId: z.string().trim().min(1).optional(),
  status: z.enum(['active', 'inactive', 'suspended']).optional(),
  department: z.string().trim().max(60).optional(),
  jobTitle: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(32).optional(),
  bio: z.string().trim().max(320).optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'users.update');
    if (auth.error) return auth.error;

    const { id: targetId } = await context.params;
    const target = db
      .prepare(`
        SELECT u.*, r.slug as role_slug, r.name as role_name
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = ?
      `)
      .get(targetId) as Record<string, unknown> | undefined;

    if (!target) {
      return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 });
    }

    const body = await parseJsonBody(req);
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Perubahan data tidak valid.' },
        { status: 400 },
      );
    }

    const data = parsed.data;
    const actor = auth.ctx.user;
    const currentRoleSlug = String(target.role_slug);
    const currentStatus = String(target.status) as 'active' | 'inactive' | 'suspended';

    if (currentRoleSlug === 'admin' && !actor.permissions.includes('roles.manage')) {
      return NextResponse.json(
        { error: 'Anda tidak memiliki izin untuk mengubah akun Administrator.' },
        { status: 403 },
      );
    }

    const nextEmail = data.email ? normalizeEmail(data.email) : String(target.email);
    if (nextEmail !== String(target.email)) {
      const dup = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(nextEmail, targetId);
      if (dup) {
        return NextResponse.json({ error: 'Email tersebut sudah digunakan pengguna lain.' }, { status: 409 });
      }
    }

    let nextRoleId = String(target.role_id);
    let nextRoleSlug = currentRoleSlug;
    let nextRoleName = String(target.role_name);
    if (data.roleId && data.roleId !== nextRoleId) {
      const newRole = db.prepare('SELECT id, slug, name FROM roles WHERE id = ?').get(data.roleId) as
        | { id: string; slug: string; name: string }
        | undefined;
      if (!newRole) {
        return NextResponse.json({ error: 'Peran baru tidak valid.' }, { status: 400 });
      }
      if (newRole.slug === 'admin' && !actor.permissions.includes('roles.manage')) {
        return NextResponse.json(
          { error: 'Hanya Administrator yang dapat menetapkan peran Administrator.' },
          { status: 403 },
        );
      }
      nextRoleId = newRole.id;
      nextRoleSlug = newRole.slug;
      nextRoleName = newRole.name;
    }

    const nextStatus = data.status ?? currentStatus;
    if (
      currentRoleSlug === 'admin' &&
      currentStatus === 'active' &&
      (nextRoleSlug !== 'admin' || nextStatus !== 'active')
    ) {
      if (getActiveAdminCount() <= 1) {
        return NextResponse.json(
          { error: 'Tidak dapat menonaktifkan atau menurunkan peran Administrator terakhir.' },
          { status: 400 },
        );
      }
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE users
      SET name = ?, email = ?, role_id = ?, status = ?, department = ?, job_title = ?, phone = ?, bio = ?, updated_at = ?
      WHERE id = ?
    `).run(
      data.name ?? String(target.name),
      nextEmail,
      nextRoleId,
      nextStatus,
      data.department ?? String(target.department),
      data.jobTitle ?? String(target.job_title),
      data.phone ?? String(target.phone),
      data.bio ?? String(target.bio),
      now,
      targetId,
    );

    if (data.newPassword) {
      const hash = hashPassword(data.newPassword);
      db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, now, targetId);
      if (targetId !== actor.id) {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
      }
    }

    if (nextStatus !== 'active') {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(targetId);
    }

    const changeSummary: string[] = [];
    if (data.roleId && nextRoleSlug !== currentRoleSlug) {
      changeSummary.push(`peran -> ${nextRoleName}`);
    }
    if (data.status && nextStatus !== currentStatus) {
      changeSummary.push(`status -> ${nextStatus}`);
    }
    if (data.newPassword) {
      changeSummary.push('kata sandi diatur ulang');
    }

    writeAuditLog({
      actorUserId: actor.id,
      actorName: actor.name,
      actorEmail: actor.email,
      action: data.newPassword
        ? 'user.password_reset'
        : data.status && nextStatus !== currentStatus
          ? 'user.status_changed'
          : 'user.update',
      targetType: 'user',
      targetId,
      details: `Memperbarui akun ${data.name ?? String(target.name)}${changeSummary.length ? ` (${changeSummary.join(', ')})` : ''}.`,
      severity: data.newPassword || (nextStatus !== 'active' && currentStatus === 'active') ? 'warning' : 'info',
    });

    const hasPassRow = db
      .prepare('SELECT CASE WHEN password_hash IS NOT NULL THEN 1 ELSE 0 END as hp FROM users WHERE id = ?')
      .get(targetId) as { hp: number };
    return NextResponse.json({
      user: {
        ...loadFullUserResponse(targetId),
        hasPassword: Boolean(hasPassRow.hp),
      },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'users.delete');
    if (auth.error) return auth.error;

    const { id: targetId } = await context.params;
    const target = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.status, r.slug as role_slug
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE u.id = ?
      `)
      .get(targetId) as
      | { id: string; name: string; email: string; status: 'active' | 'inactive' | 'suspended'; role_slug: string }
      | undefined;

    if (!target) {
      return NextResponse.json({ error: 'Pengguna tidak ditemukan.' }, { status: 404 });
    }

    const check = canEditOrDeleteUser({
      actorId: auth.ctx.user.id,
      actorPermissions: auth.ctx.user.permissions,
      targetId: target.id,
      targetRoleSlug: target.role_slug,
      action: 'delete',
      activeAdminCount: getActiveAdminCount(),
      targetStatus: target.status,
    });

    if (!check.allowed) {
      return NextResponse.json({ error: check.reason || 'Penghapusan tidak diizinkan.' }, { status: 400 });
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'user.delete',
      targetType: 'user',
      targetId,
      details: `Menghapus akun pengguna ${target.name} (${target.email}).`,
      severity: 'critical',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
