import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, newId, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { getValidUserIds, loadProjectById, loadWorkspaceProjects, parseJsonBody, serverError } from '@/server/queries';
import { clampProgress, generateProjectCode } from '@/src/lib/workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const projectCreateSchema = z.object({
  name: z.string().trim().min(2, 'Nama projek minimal 2 karakter.').max(100),
  code: z.string().trim().max(20).optional(),
  description: z.string().trim().max(500).default(''),
  status: z.enum(['planned', 'active', 'on_hold', 'completed']).default('planned'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).default('medium'),
  progress: z.number().finite().min(0).max(100).default(0),
  startDate: z.string().trim().max(20).default(''),
  dueDate: z.string().trim().max(20).default(''),
  assigneeIds: z.array(z.string().trim()).max(100).default([]),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.read');
    if (auth.error) return auth.error;

    const { id: workspaceId } = await context.params;
    const exists = db.prepare('SELECT id FROM workspaces WHERE id = ?').get(workspaceId);
    if (!exists) {
      return NextResponse.json({ error: 'Workspace tidak ditemukan.' }, { status: 404 });
    }

    const url = new URL(req.url);
    const projects = loadWorkspaceProjects(workspaceId, {
      search: url.searchParams.get('search') || undefined,
      status: url.searchParams.get('status') || undefined,
      priority: url.searchParams.get('priority') || undefined,
      assigneeId: url.searchParams.get('assigneeId') || undefined,
    });

    return NextResponse.json({ projects });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'projects.manage');
    if (auth.error) return auth.error;

    const { id: workspaceId } = await context.params;
    const ws = db.prepare('SELECT id, name FROM workspaces WHERE id = ?').get(workspaceId) as
      | { id: string; name: string }
      | undefined;
    if (!ws) {
      return NextResponse.json({ error: 'Workspace tidak ditemukan.' }, { status: 404 });
    }

    const body = await parseJsonBody(req);
    const parsed = projectCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data projek tidak valid.' },
        { status: 400 },
      );
    }

    if (parsed.data.startDate && parsed.data.dueDate && parsed.data.dueDate < parsed.data.startDate) {
      return NextResponse.json(
        { error: 'Tenggat waktu tidak boleh lebih awal dari tanggal mulai.' },
        { status: 400 },
      );
    }

    const existingCodes = (
      db.prepare('SELECT code FROM projects WHERE workspace_id = ?').all(workspaceId) as Array<{ code: string }>
    ).map((r) => r.code);
    const projectCode = parsed.data.code?.trim()
      ? parsed.data.code.trim().toUpperCase().slice(0, 20)
      : generateProjectCode(ws.name, existingCodes);

    const validAssigneeIds = getValidUserIds(parsed.data.assigneeIds);
    const progress = parsed.data.status === 'completed' ? 100 : clampProgress(parsed.data.progress);
    const projectId = newId('prj');
    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO projects (
          id, workspace_id, code, name, description, status, priority, progress,
          start_date, due_date, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        projectId,
        workspaceId,
        projectCode,
        parsed.data.name,
        parsed.data.description,
        parsed.data.status,
        parsed.data.priority,
        progress,
        parsed.data.startDate,
        parsed.data.dueDate,
        auth.ctx.user.id,
        now,
        now,
      );

      const insertMember = db.prepare(`
        INSERT OR IGNORE INTO project_members (project_id, user_id, assigned_by, assigned_at)
        VALUES (?, ?, ?, ?)
      `);
      for (const userId of validAssigneeIds) {
        insertMember.run(projectId, userId, auth.ctx.user.id, now);
      }

      db.prepare('UPDATE workspaces SET updated_at = ? WHERE id = ?').run(now, workspaceId);
    });
    tx();

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'project.create',
      targetType: 'project',
      targetId: projectId,
      details: `Membuat projek "${parsed.data.name}" (${projectCode}) di workspace "${ws.name}" dengan ${validAssigneeIds.length} anggota tim.`,
      severity: 'info',
    });

    return NextResponse.json({ project: loadProjectById(projectId) }, { status: 201 });
  } catch (err) {
    return serverError(err);
  }
}
