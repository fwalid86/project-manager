import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { getValidUserIds, loadProjectById, parseJsonBody, serverError } from '@/server/queries';
import { clampProgress } from '@/src/lib/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const projectUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nama projek minimal 2 karakter.').max(100).optional(),
  code: z.string().trim().min(2, 'Kode projek minimal 2 karakter.').max(20).optional(),
  description: z.string().trim().max(500).optional(),
  status: z.enum(['planned', 'active', 'on_hold', 'completed']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  progress: z.number().finite().min(0).max(100).optional(),
  startDate: z.string().trim().max(20).optional(),
  dueDate: z.string().trim().max(20).optional(),
  assigneeIds: z.array(z.string().trim()).max(100).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'projects.manage');
    if (auth.error) return auth.error;

    const { id: projectId } = await context.params;
    const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Projek tidak ditemukan.' }, { status: 404 });
    }

    const body = await parseJsonBody(req);
    const parsed = projectUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Perubahan projek tidak valid.' },
        { status: 400 },
      );
    }

    const nextStartDate = parsed.data.startDate ?? String(existing.start_date);
    const nextDueDate = parsed.data.dueDate ?? String(existing.due_date);
    if (nextStartDate && nextDueDate && nextDueDate < nextStartDate) {
      return NextResponse.json(
        { error: 'Tenggat waktu tidak boleh lebih awal dari tanggal mulai.' },
        { status: 400 },
      );
    }

    const nextName = parsed.data.name ?? String(existing.name);
    const nextCode = parsed.data.code ? parsed.data.code.toUpperCase().slice(0, 20) : String(existing.code);
    const nextDesc = parsed.data.description ?? String(existing.description);
    const nextStatus = parsed.data.status ?? String(existing.status);
    const nextPriority = parsed.data.priority ?? String(existing.priority);
    const rawProgress = parsed.data.progress !== undefined ? parsed.data.progress : Number(existing.progress);
    const nextProgress = nextStatus === 'completed' ? 100 : clampProgress(rawProgress);
    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE projects
        SET code = ?, name = ?, description = ?, status = ?, priority = ?, progress = ?,
            start_date = ?, due_date = ?, updated_at = ?
        WHERE id = ?
      `).run(nextCode, nextName, nextDesc, nextStatus, nextPriority, nextProgress, nextStartDate, nextDueDate, now, projectId);

      if (parsed.data.assigneeIds !== undefined) {
        const validIds = getValidUserIds(parsed.data.assigneeIds);
        db.prepare('DELETE FROM project_members WHERE project_id = ?').run(projectId);
        const insertMember = db.prepare(`
          INSERT OR IGNORE INTO project_members (project_id, user_id, assigned_by, assigned_at)
          VALUES (?, ?, ?, ?)
        `);
        for (const userId of validIds) {
          insertMember.run(projectId, userId, auth.ctx.user.id, now);
        }
      }

      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(now, String(existing.workspace_id));
    });
    tx();

    const updated = loadProjectById(projectId);
    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'project.update',
      targetType: 'project',
      targetId: projectId,
      details: `Memperbarui projek "${nextName}" (${nextCode}).`,
      severity: 'info',
    });

    return NextResponse.json({ project: updated });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'projects.manage');
    if (auth.error) return auth.error;

    const { id: projectId } = await context.params;
    const existing = db.prepare('SELECT id, name, code, workspace_id FROM projects WHERE id = ?').get(projectId) as
      | { id: string; name: string; code: string; workspace_id: string }
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Projek tidak ditemukan.' }, { status: 404 });
    }

    const now = new Date().toISOString();
    db.prepare('DELETE FROM projects WHERE id = ?').run(projectId);
    db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(now, existing.workspace_id);

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'project.delete',
      targetType: 'project',
      targetId: projectId,
      details: `Menghapus projek "${existing.name}" (${existing.code}).`,
      severity: 'warning',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
