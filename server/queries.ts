import { NextResponse } from 'next/server';
import { db, initSchema } from './db';
import { getUserPermissionsByRoleId } from './auth';
import { sanitizeSlug } from '@/src/lib/validation';
import { normalizeAssigneeIds } from '@/src/lib/workspace';

export interface TeamMemberRow {
  id: string;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
  avatarUrl: string;
  status: string;
}

const globalForRate = globalThis as unknown as {
  __karsaAuthAttempts?: Map<string, number[]>;
};
const authAttempts = globalForRate.__karsaAuthAttempts ?? new Map<string, number[]>();
globalForRate.__karsaAuthAttempts = authAttempts;

export function checkRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const list = (authAttempts.get(key) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= maxRequests) {
    authAttempts.set(key, list);
    return false;
  }
  list.push(now);
  authAttempts.set(key, list);
  return true;
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp && realIp.trim()) {
    return realIp.trim();
  }
  return '—';
}

export async function parseJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function getTotalUserCount(): number {
  initSchema();
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  return row.cnt;
}

export function getActiveAdminCount(): number {
  initSchema();
  const row = db
    .prepare(`
      SELECT COUNT(*) as cnt
      FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE r.slug = 'admin' AND u.status = 'active'
    `)
    .get() as { cnt: number };
  return row.cnt;
}

export function loadFullUserResponse(userId: string) {
  initSchema();
  const row = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role_id, u.status, u.department, u.job_title,
        u.phone, u.bio, u.avatar_url, u.theme, u.timezone, u.notify_email, u.notify_security,
        u.created_at, u.updated_at, u.last_login_at,
        r.slug AS role_slug, r.name AS role_name
      FROM users u
      JOIN roles r ON r.id = u.role_id
      WHERE u.id = ?
    `)
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return null;
  const roleId = String(row.role_id);
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    roleId,
    roleSlug: String(row.role_slug),
    roleName: String(row.role_name),
    status: String(row.status),
    department: String(row.department),
    jobTitle: String(row.job_title),
    phone: String(row.phone),
    bio: String(row.bio),
    avatarUrl: String(row.avatar_url),
    theme: row.theme === 'dark' ? 'dark' : 'light',
    timezone: String(row.timezone),
    notifyEmail: Number(row.notify_email) === 1,
    notifySecurity: Number(row.notify_security) === 1,
    permissions: getUserPermissionsByRoleId(roleId),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
  };
}

export function getValidUserIds(ids: readonly string[]): string[] {
  initSchema();
  const unique = normalizeAssigneeIds(ids);
  if (unique.length === 0) return [];
  const placeholders = unique.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT id FROM users WHERE id IN (${placeholders})`)
    .all(...unique) as Array<{ id: string }>;
  const existing = new Set(rows.map((r) => r.id));
  return unique.filter((id) => existing.has(id));
}

export function loadAssigneesByProjectIds(projectIds: readonly string[]): Map<string, TeamMemberRow[]> {
  initSchema();
  const map = new Map<string, TeamMemberRow[]>();
  if (projectIds.length === 0) return map;
  const placeholders = projectIds.map(() => '?').join(',');
  const rows = db
    .prepare(`
      SELECT
        pm.project_id as projectId,
        u.id, u.name, u.email, u.department, u.job_title as jobTitle, u.avatar_url as avatarUrl, u.status
      FROM project_members pm
      JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id IN (${placeholders})
      ORDER BY u.name ASC
    `)
    .all(...projectIds) as Array<TeamMemberRow & { projectId: string }>;

  for (const row of rows) {
    const list = map.get(row.projectId) || [];
    list.push({
      id: row.id,
      name: row.name,
      email: row.email,
      department: row.department,
      jobTitle: row.jobTitle,
      avatarUrl: row.avatarUrl,
      status: row.status,
    });
    map.set(row.projectId, list);
  }
  return map;
}

export function loadProjectById(projectId: string) {
  initSchema();
  const row = db
    .prepare(`
      SELECT
        id, workspace_id as workspaceId, code, name, description, status, priority, progress,
        start_date as startDate, due_date as dueDate, created_by as createdBy,
        created_at as createdAt, updated_at as updatedAt
      FROM projects
      WHERE id = ?
    `)
    .get(projectId) as Record<string, unknown> | undefined;
  if (!row) return null;
  const assigneeMap = loadAssigneesByProjectIds([projectId]);
  return {
    ...row,
    progress: Number(row.progress) || 0,
    assignees: assigneeMap.get(projectId) || [],
  };
}

export function loadWorkspaceProjects(
  workspaceId: string,
  filters?: { search?: string; status?: string; priority?: string; assigneeId?: string },
) {
  initSchema();
  const clauses: string[] = ['p.workspace_id = ?'];
  const params: Array<string | number> = [workspaceId];

  if (filters?.status && filters.status !== 'all' && ['planned', 'active', 'on_hold', 'completed'].includes(filters.status)) {
    clauses.push('p.status = ?');
    params.push(filters.status);
  }
  if (filters?.priority && filters.priority !== 'all' && ['low', 'medium', 'high', 'urgent'].includes(filters.priority)) {
    clauses.push('p.priority = ?');
    params.push(filters.priority);
  }
  if (filters?.assigneeId && filters.assigneeId !== 'all') {
    clauses.push('EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = p.id AND pm.user_id = ?)');
    params.push(filters.assigneeId);
  }
  if (filters?.search?.trim()) {
    const like = `%${filters.search.trim().toLowerCase()}%`;
    clauses.push(`(
      LOWER(p.name) LIKE ? OR
      LOWER(p.code) LIKE ? OR
      LOWER(p.description) LIKE ? OR
      EXISTS (
        SELECT 1 FROM project_members pm
        JOIN users u ON u.id = pm.user_id
        WHERE pm.project_id = p.id AND LOWER(u.name) LIKE ?
      )
    )`);
    params.push(like, like, like, like);
  }

  const rows = db
    .prepare(`
      SELECT
        p.id, p.workspace_id as workspaceId, p.code, p.name, p.description, p.status, p.priority, p.progress,
        p.start_date as startDate, p.due_date as dueDate, p.created_by as createdBy,
        p.created_at as createdAt, p.updated_at as updatedAt
      FROM projects p
      WHERE ${clauses.join(' AND ')}
      ORDER BY
        CASE p.status
          WHEN 'active' THEN 1
          WHEN 'planned' THEN 2
          WHEN 'on_hold' THEN 3
          WHEN 'completed' THEN 4
          ELSE 5
        END ASC,
        p.updated_at DESC
    `)
    .all(...params) as Array<Record<string, unknown>>;

  const ids = rows.map((r) => String(r.id));
  const assigneeMap = loadAssigneesByProjectIds(ids);

  return rows.map((row) => ({
    id: String(row.id),
    workspaceId: String(row.workspaceId),
    code: String(row.code),
    name: String(row.name),
    description: String(row.description),
    status: String(row.status),
    priority: String(row.priority),
    progress: Number(row.progress) || 0,
    startDate: String(row.startDate),
    dueDate: String(row.dueDate),
    createdBy: row.createdBy ? String(row.createdBy) : null,
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
    assignees: assigneeMap.get(String(row.id)) || [],
  }));
}

export function buildUniqueWorkspaceSlug(name: string, excludeId?: string): string {
  initSchema();
  const base = sanitizeSlug(name) || `workspace-${Date.now().toString().slice(-6)}`;
  let candidate = base;
  let suffix = 2;
  while (true) {
    const row = excludeId
      ? db.prepare('SELECT id FROM workspaces WHERE slug = ? AND id != ?').get(candidate, excludeId)
      : db.prepare('SELECT id FROM workspaces WHERE slug = ?').get(candidate);
    if (!row) return candidate;
    candidate = `${base.slice(0, 42)}-${suffix}`;
    suffix += 1;
  }
}

export function serverError(err: unknown) {
  console.error('API route error:', err);
  return NextResponse.json({ error: 'Terjadi kesalahan internal pada server.' }, { status: 500 });
}
