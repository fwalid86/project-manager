import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db, initSchema, newId, writeAuditLog } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { buildUniqueWorkspaceSlug, parseJsonBody, serverError, type TeamMemberRow } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2, 'Nama workspace minimal 2 karakter.').max(80),
  description: z.string().trim().max(320).default(''),
  color: z.enum(['slate', 'blue', 'emerald', 'amber', 'rose']).default('blue'),
  status: z.enum(['active', 'archived']).default('active'),
});

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.read');
    if (auth.error) return auth.error;

    const url = new URL(req.url);
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const statusFilter = (url.searchParams.get('status') || 'all').trim();

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(LOWER(w.name) LIKE ? OR LOWER(w.description) LIKE ? OR LOWER(w.slug) LIKE ?)');
      params.push(like, like, like);
    }
    if (statusFilter && statusFilter !== 'all' && ['active', 'archived'].includes(statusFilter)) {
      clauses.push('w.status = ?');
      params.push(statusFilter);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const workspaceRows = db
      .prepare(`
        SELECT
          w.id, w.name, w.slug, w.description, w.color, w.status,
          w.created_by as createdBy, w.created_at as createdAt, w.updated_at as updatedAt,
          COUNT(DISTINCT p.id) as totalProjects,
          COUNT(DISTINCT CASE WHEN p.status = 'active' THEN p.id END) as activeProjects,
          COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as completedProjects,
          COALESCE(ROUND(AVG(p.progress)), 0) as avgProgress
        FROM workspaces w
        LEFT JOIN projects p ON p.workspace_id = w.id
        ${whereSql}
        GROUP BY w.id
        ORDER BY
          CASE w.status WHEN 'active' THEN 0 ELSE 1 END ASC,
          w.updated_at DESC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    const memberPreviewRows = db
      .prepare(`
        SELECT DISTINCT
          p.workspace_id as workspaceId,
          u.id, u.name, u.email, u.department, u.job_title as jobTitle, u.avatar_url as avatarUrl, u.status
        FROM projects p
        JOIN project_members pm ON pm.project_id = p.id
        JOIN users u ON u.id = pm.user_id
        ORDER BY u.name ASC
      `)
      .all() as Array<TeamMemberRow & { workspaceId: string }>;

    const membersByWs = new Map<string, TeamMemberRow[]>();
    for (const row of memberPreviewRows) {
      const list = membersByWs.get(row.workspaceId) || [];
      list.push({
        id: row.id,
        name: row.name,
        email: row.email,
        department: row.department,
        jobTitle: row.jobTitle,
        avatarUrl: row.avatarUrl,
        status: row.status,
      });
      membersByWs.set(row.workspaceId, list);
    }

    const workspaces = workspaceRows.map((row) => {
      const id = String(row.id);
      const members = membersByWs.get(id) || [];
      return {
        ...row,
        totalProjects: Number(row.totalProjects) || 0,
        activeProjects: Number(row.activeProjects) || 0,
        completedProjects: Number(row.completedProjects) || 0,
        avgProgress: Number(row.avgProgress) || 0,
        memberCount: members.length,
        membersPreview: members.slice(0, 5),
      };
    });

    return NextResponse.json({ workspaces });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'workspaces.manage');
    if (auth.error) return auth.error;

    const body = await parseJsonBody(req);
    const parsed = workspaceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Data workspace tidak valid.' },
        { status: 400 },
      );
    }

    const workspaceId = newId('ws');
    const slug = buildUniqueWorkspaceSlug(parsed.data.name);
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO workspaces (id, name, slug, description, color, status, created_by, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      workspaceId,
      parsed.data.name,
      slug,
      parsed.data.description,
      parsed.data.color,
      parsed.data.status,
      auth.ctx.user.id,
      now,
      now,
    );

    writeAuditLog({
      actorUserId: auth.ctx.user.id,
      actorName: auth.ctx.user.name,
      actorEmail: auth.ctx.user.email,
      action: 'workspace.create',
      targetType: 'workspace',
      targetId: workspaceId,
      details: `Membuat workspace "${parsed.data.name}".`,
      severity: 'info',
    });

    return NextResponse.json(
      {
        workspace: {
          id: workspaceId,
          name: parsed.data.name,
          slug,
          description: parsed.data.description,
          color: parsed.data.color,
          status: parsed.data.status,
          createdBy: auth.ctx.user.id,
          createdAt: now,
          updatedAt: now,
          totalProjects: 0,
          activeProjects: 0,
          completedProjects: 0,
          avgProgress: 0,
          memberCount: 0,
          membersPreview: [],
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return serverError(err);
  }
}
