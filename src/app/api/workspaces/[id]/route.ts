import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import {
  buildUniqueWorkspaceSlug,
  loadWorkspaceProjects,
  parseJsonBody,
  serverError,
  type TeamMemberRow,
} from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const workspaceUpdateSchema = z.object({
  name: z.string().trim().min(2, 'Nama workspace minimal 2 karakter.').max(80).optional(),
  description: z.string().trim().max(320).optional(),
  color: z.enum(['slate', 'blue', 'emerald', 'amber', 'rose']).optional(),
  status: z.enum(['active', 'archived']).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.read');
    if (auth.error) return auth.error;

    const { id: workspaceId } = await context.params;
    const ws = db
      .prepare(`
        SELECT
          id, name, slug, description, color, status,
          created_by as createdBy, created_at as createdAt, updated_at as updatedAt
        FROM workspaces
        WHERE id = ?
      `)
      .get(workspaceId) as Record<string, unknown> | undefined;

    if (!ws) {
      return NextResponse.json({ error: 'Workspace tidak ditemukan.' }, { status: 404 });
    }

    const projects = loadWorkspaceProjects(workspaceId);
    const memberSet = new Map<string, TeamMemberRow>();
    let progressSum = 0;
    let activeProjects = 0;
    let completedProjects = 0;

    for (const prj of projects) {
      progressSum += Number(prj.progress) || 0;
      if (prj.status === 'active') activeProjects += 1;
      if (prj.status === 'completed') completedProjects += 1;
      for (const m of prj.assignees as TeamMemberRow[]) {
        memberSet.set(m.id, m);
      }
    }

    return NextResponse.json({
      workspace: {
        ...ws,
        totalProjects: projects.length,
        activeProjects,
        completedProjects,
        avgProgress: projects.length === 0 ? 0 : Math.round(progressSum / projects.length),
        memberCount: memberSet.size,
        membersPreview: Array.from(memberSet.values()).slice(0, 5),
      },
      projects,
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.manage');
    if (auth.error) return auth.error;

    const { id: workspaceId } = await context.params;
    const existing = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(workspaceId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Workspace tidak ditemukan.' }, { status: 404 });
    }

    const body = await parseJsonBody(req);
    const parsed = workspaceUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Perubahan workspace tidak valid.' },
        { status: 400 },
      );
    }

    const nextName = parsed.data.name ?? String(existing.name);
    const nextSlug =
      parsed.data.name && parsed.data.name !== String(existing.name)
        ? buildUniqueWorkspaceSlug(nextName, workspaceId)
        : String(existing.slug);
    const nextDesc = parsed.data.description ?? String(existing.description);
    const nextColor = parsed.data.color ?? String(existing.color);
    const nextStatus = parsed.data.status ?? String(existing.status);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE workspaces
      SET name = ?, slug = ?, description = ?, color = ?, status = ?, updated_at = ?
      WHERE id = ?
    `).run(nextName, nextSlug, nextDesc, nextColor, nextStatus, now, workspaceId);

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'workspace.update',
      targetType: 'workspace',
      targetId: workspaceId,
      details: `Memperbarui workspace "${nextName}"${nextStatus !== String(existing.status) ? ` (status -> ${nextStatus})` : ''}.`,
      severity: 'info',
    });

    const projects = loadWorkspaceProjects(workspaceId);
    const memberSet = new Map<string, TeamMemberRow>();
    let progressSum = 0;
    let activeProjects = 0;
    let completedProjects = 0;
    for (const prj of projects) {
      progressSum += Number(prj.progress) || 0;
      if (prj.status === 'active') activeProjects += 1;
      if (prj.status === 'completed') completedProjects += 1;
      for (const m of prj.assignees as TeamMemberRow[]) {
        memberSet.set(m.id, m);
      }
    }

    return NextResponse.json({
      workspace: {
        id: workspaceId,
        name: nextName,
        slug: nextSlug,
        description: nextDesc,
        color: nextColor,
        status: nextStatus,
        createdBy: existing.created_by ? String(existing.created_by) : null,
        createdAt: String(existing.created_at),
        updatedAt: now,
        totalProjects: projects.length,
        activeProjects,
        completedProjects,
        avgProgress: projects.length === 0 ? 0 : Math.round(progressSum / projects.length),
        memberCount: memberSet.size,
        membersPreview: Array.from(memberSet.values()).slice(0, 5),
      },
    });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.manage');
    if (auth.error) return auth.error;

    const { id: workspaceId } = await context.params;
    const existing = db.prepare('SELECT id, name FROM workspaces WHERE id = ?').get(workspaceId) as
      | { id: string; name: string }
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: 'Workspace tidak ditemukan.' }, { status: 404 });
    }

    const projectCount = (
      db.prepare('SELECT COUNT(*) as cnt FROM projects WHERE workspace_id = ?').get(workspaceId) as { cnt: number }
    ).cnt;
    db.prepare('DELETE FROM workspaces WHERE id = ?').run(workspaceId);

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'workspace.delete',
      targetType: 'workspace',
      targetId: workspaceId,
      details: `Menghapus workspace "${existing.name}" beserta ${projectCount} projek di dalamnya.`,
      severity: 'warning',
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError(err);
  }
}
