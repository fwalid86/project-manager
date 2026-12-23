import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, newId, writeAuditLog } from '@/server/db';
import { getUserPermissionsByRoleId, requireAuth } from '@/server/auth';
import { parseJsonBody, serverError } from '@/server/queries';
import { sanitizeSlug } from '@/src/lib/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const roleCreateSchema = z.object({
  name: z.string().trim().min(2, 'Nama peran minimal 2 karakter.').max(50),
  slug: z.string().trim().max(48).optional(),
  description: z.string().trim().max(200).default(''),
  permissions: z.array(z.string()).default(['dashboard.view', 'profile.edit']),
});

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req);
    if (auth.error) return auth.error;

    const perms = auth.ctx.user.permissions;
    if (!perms.includes('roles.read') && !perms.includes('users.read') && !perms.includes('users.create')) {
      return NextResponse.json({ error: 'Anda tidak memiliki izin untuk melihat daftar peran.' }, { status: 403 });
    }

    const permissionsCatalog = db
      .prepare('SELECT id, code, module, label, description FROM permissions ORDER BY module ASC, code ASC')
      .all();

    const roles = db
      .prepare(`
        SELECT
          r.id, r.slug, r.name, r.description, r.is_system as isSystem,
          r.created_at as createdAt, r.updated_at as updatedAt,
          COUNT(u.id) as userCount
        FROM roles r
        LEFT JOIN users u ON u.role_id = r.id
        GROUP BY r.id
        ORDER BY
          CASE r.slug
            WHEN 'admin' THEN 1
            WHEN 'manajer' THEN 2
            WHEN 'editor' THEN 3
            WHEN 'pengamat' THEN 4
            ELSE 5
          END ASC,
          r.name ASC
      `)
      .all()
      .map((row) => {
        const r = row as Record<string, unknown>;
        return {
          ...r,
          isSystem: Boolean(r.isSystem),
          permissions: getUserPermissionsByRoleId(String(r.id)),
        };
      });

    return NextResponse.json({ roles, permissionsCatalog });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'roles.manage');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = roleCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data peran tidak valid.' },
        { status: 400 },
      );
    }

    const slug = sanitizeSlug(parsed.data.slug || parsed.data.name);
    if (!slug || slug.length < 2) {
      return NextResponse.json({ error: 'Slug peran tidak valid.' }, { status: 400 });
    }

    if (db.prepare('SELECT id FROM roles WHERE slug = ?').get(slug)) {
      return NextResponse.json({ error: `Peran dengan pengenal "${slug}" sudah ada.` }, { status: 409 });
    }

    const roleId = newId('rol');
    const now = new Date().toISOString();
    const validPerms = new Set(
      (db.prepare('SELECT id, code FROM permissions').all() as Array<{ id: string; code: string }>).map((p) => p.code),
    );
    const selectedCodes = Array.from(new Set(parsed.data.permissions.filter((c) => validPerms.has(c))));

    const createTx = db.transaction(() => {
      db.prepare(`
        INSERT INTO roles (id, slug, name, description, is_system, created_at, updated_at)
        VALUES (?, ?, ?, ?, 0, ?, ?)
      `).run(roleId, slug, parsed.data.name, parsed.data.description, now, now);

      const getPerm = db.prepare('SELECT id FROM permissions WHERE code = ?');
      const link = db.prepare('INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
      for (const code of selectedCodes) {
        const p = getPerm.get(code) as { id: string } | undefined;
        if (p) link.run(roleId, p.id);
      }
    });
    createTx();

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'role.create',
      targetType: 'role',
      targetId: roleId,
      details: `Membuat peran baru "${parsed.data.name}" dengan ${selectedCodes.length} izin.`,
      severity: 'info',
    });

    return NextResponse.json(
      {
        role: {
          id: roleId,
          slug,
          name: parsed.data.name,
          description: parsed.data.description,
          isSystem: false,
          userCount: 0,
          permissions: selectedCodes,
          createdAt: now,
          updatedAt: now,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return serverError(err);
  }
}
