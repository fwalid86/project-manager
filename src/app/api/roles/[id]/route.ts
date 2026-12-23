import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { getUserPermissionsByRoleId, requireAuth } from '@/server/auth';
import { parseJsonBody, serverError } from '@/server/queries';
import { ensureAdminBaselinePermissions } from '@/src/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const roleUpdateSchema = z.object({
  name: z.string().trim().min(2).max(50).optional(),
  description: z.string().trim().max(200).optional(),
  permissions: z.array(z.string()).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'roles.manage');
    if (auth.error) return auth.error;

    const { id: roleId } = await context.params;
    const existing = db.prepare('SELECT * FROM roles WHERE id = ?').get(roleId) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Peran tidak ditemukan.' }, { status: 404 });
    }

    const body = await parseJsonBody(req);
    const parsed = roleUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Perubahan peran tidak valid.' },
        { status: 400 },
      );
    }

    const now = new Date().toISOString();
    const slug = String(existing.slug);
    const nextName = parsed.data.name ?? String(existing.name);
    const nextDesc = parsed.data.description ?? String(existing.description);

    const updateTx = db.transaction(() => {
      db.prepare('UPDATE roles SET name = ?, description = ?, updated_at = ? WHERE id = ?').run(
        nextName,
        nextDesc,
        now,
        roleId,
      );

      if (parsed.data.permissions) {
        const safeCodes = ensureAdminBaselinePermissions(slug, parsed.data.permissions);
        const validPermRows = db.prepare('SELECT id, code FROM permissions').all() as Array<{ id: string; code: string }>;
        const permMap = new Map(validPermRows.map((p) => [p.code, p.id]));

        db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(roleId);
        const link = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
        for (const code of safeCodes) {
          const permId = permMap.get(code);
          if (permId) link.run(roleId, permId);
        }
      }
    });
    updateTx();

    const updatedPerms = getUserPermissionsByRoleId(roleId);
    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'role.update',
      targetType: 'role',
      targetId: roleId,
      details: `Memperbarui konfigurasi izin untuk peran "${nextName}" (${updatedPerms.length} izin aktif).`,
      severity: 'warning',
    });

    const userCount = (db.prepare('SELECT COUNT(*) as cnt FROM users WHERE role_id = ?').get(roleId) as { cnt: number }).cnt;
    return NextResponse.json({
      role: {
        id: roleId,
        slug,
        name: nextName,
        description: nextDesc,
        isSystem: Boolean(existing.is_system),
        userCount,
        permissions: updatedPerms,
        createdAt: String(existing.created_at),
        updatedAt: now,
      },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'roles.manage');
    if (auth.error) return auth.error;

    const { id: roleId } = await context.params;
    const existing = db.prepare('SELECT id, name, slug, is_system FROM roles WHERE id = ?').get(roleId) as
      | { id: string; name: string; slug: string; is_system: number }
      | undefined;

    if (!existing) {
      return NextResponse.json({ error: 'Peran tidak ditemukan.' }, { status: 404 });
    }

    if (existing.is_system === 1) {
      return NextResponse.json({ error: 'Peran bawaan sistem tidak dapat dihapus.' }, { status: 400 });
    }

    const assignedCount = (db.prepare('SELECT COUNT(*) as cnt FROM users WHERE role_id = ?').get(roleId) as { cnt: number }).cnt;
    if (assignedCount > 0) {
      return NextResponse.json(
        { error: `Peran "${existing.name}" masih digunakan oleh ${assignedCount} pengguna. Pindahkan pengguna terlebih dahulu.` },
        { status: 400 },
      );
    }

    db.prepare('DELETE FROM roles WHERE id = ?').run(roleId);

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'role.delete',
      targetType: 'role',
      targetId: roleId,
      details: `Menghapus peran kustom "${existing.name}".`,
      severity: 'warning',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
