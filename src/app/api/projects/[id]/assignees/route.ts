import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { getValidUserIds, loadProjectById, parseJsonBody, serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const projectAssigneesSchema = z.object({
  assigneeIds: z.array(z.string().trim()).max(100),
});

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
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

    const body = await parseJsonBody(req);
    const parsed = projectAssigneesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Daftar anggota tim tidak valid.' }, { status: 400 });
    }

    const validIds = getValidUserIds(parsed.data.assigneeIds);
    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare('DELETE FROM project_members WHERE project_id = ?').run(projectId);
      const insertMember = db.prepare(`
        INSERT OR IGNORE INTO project_members (project_id, user_id, assigned_by, assigned_at)
        VALUES (?, ?, ?, ?)
      `);
      for (const userId of validIds) {
        insertMember.run(projectId, userId, auth.ctx.user.id, now);
      }
      db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now, projectId);
      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(now, existing.workspace_id);
    });
    tx();

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'project.assignees_updated',
      targetType: 'project',
      targetId: projectId,
      details: `Memperbarui penugasan tim projek "${existing.name}" (${existing.code}) menjadi ${validIds.length} anggota.`,
      severity: 'info',
    });

    return NextResponse.json({ project: loadProjectById(projectId) });
  } catch (err) {
    return serverError(err);
  }
}
