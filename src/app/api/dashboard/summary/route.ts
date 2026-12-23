import { NextResponse } from 'next/server';
import { db, initSchema } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { getTotalUserCount, serverError } from '@/server/queries';
import { computeRoleDistribution } from '@/src/lib/rbac';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'dashboard.view');
    if (auth.error) return auth.error;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

    const totalUsers = getTotalUserCount();
    const activeUsers = (db.prepare("SELECT COUNT(*) as cnt FROM users WHERE status = 'active'").get() as { cnt: number }).cnt;
    const inactiveOrSuspended = totalUsers - activeUsers;
    const totalRoles = (db.prepare('SELECT COUNT(*) as cnt FROM roles').get() as { cnt: number }).cnt;
    const activeSessions = (
      db.prepare('SELECT COUNT(*) as cnt FROM sessions WHERE expires_at > ?').get(now.toISOString()) as { cnt: number }
    ).cnt;
    const eventsLast7Days = (
      db.prepare('SELECT COUNT(*) as cnt FROM audit_logs WHERE created_at >= ?').get(sevenDaysAgo) as { cnt: number }
    ).cnt;
    const newUsersThisMonth = (
      db.prepare('SELECT COUNT(*) as cnt FROM users WHERE created_at >= ?').get(monthStart) as { cnt: number }
    ).cnt;

    const roleRows = db
      .prepare(`
        SELECT r.slug, r.name, COUNT(u.id) as userCount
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
          userCount DESC,
          r.name ASC
      `)
      .all() as Array<{ slug: string; name: string; userCount: number }>;

    const roleDistribution = computeRoleDistribution(roleRows);

    const dayBuckets: Array<{ date: string; label: string; logins: number; changes: number; total: number }> = [];
    const formatter = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric' });
    const bucketMap = new Map<string, { logins: number; changes: number; total: number }>();

    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86_400_000);
      const key = d.toISOString().slice(0, 10);
      bucketMap.set(key, { logins: 0, changes: 0, total: 0 });
      dayBuckets.push({
        date: key,
        label: formatter.format(d),
        logins: 0,
        changes: 0,
        total: 0,
      });
    }

    const recentAuditRows = db
      .prepare('SELECT action, created_at FROM audit_logs WHERE created_at >= ?')
      .all(sevenDaysAgo) as Array<{ action: string; created_at: string }>;

    for (const evt of recentAuditRows) {
      const key = evt.created_at.slice(0, 10);
      const bucket = bucketMap.get(key);
      if (!bucket) continue;
      bucket.total += 1;
      if (evt.action === 'user.login' || evt.action === 'user.register') {
        bucket.logins += 1;
      } else {
        bucket.changes += 1;
      }
    }

    for (const item of dayBuckets) {
      const b = bucketMap.get(item.date);
      if (b) {
        item.logins = b.logins;
        item.changes = b.changes;
        item.total = b.total;
      }
    }

    const canReadAudit = auth.ctx.user.permissions.includes('audit.read');
    const recentLogs = canReadAudit
      ? db
          .prepare(`
            SELECT id, actor_user_id as actorUserId, actor_name as actorName, actor_email as actorEmail,
                   action, target_type as targetType, target_id as targetId, details, severity, created_at as createdAt
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT 6
          `)
          .all()
      : [];

    const canReadUsers = auth.ctx.user.permissions.includes('users.read');
    const recentUsers = canReadUsers
      ? db
          .prepare(`
            SELECT u.id, u.name, u.email, r.name as roleName, u.department, u.status, u.avatar_url as avatarUrl, u.created_at as createdAt
            FROM users u
            JOIN roles r ON r.id = u.role_id
            ORDER BY u.created_at DESC
            LIMIT 5
          `)
          .all()
      : [];

    const totalWorkspaces = (
      db.prepare("SELECT COUNT(*) as cnt FROM workspaces WHERE status = 'active'").get() as { cnt: number }
    ).cnt;
    const totalProjects = (db.prepare('SELECT COUNT(*) as cnt FROM projects').get() as { cnt: number }).cnt;
    const activeProjects = (
      db.prepare("SELECT COUNT(*) as cnt FROM projects WHERE status = 'active'").get() as { cnt: number }
    ).cnt;
    const completedProjects = (
      db.prepare("SELECT COUNT(*) as cnt FROM projects WHERE status = 'completed'").get() as { cnt: number }
    ).cnt;

    return NextResponse.json({
      stats: {
        totalUsers,
        activeUsers,
        inactiveOrSuspended,
        totalRoles,
        activeSessions,
        eventsLast7Days,
        newUsersThisMonth,
        totalWorkspaces,
        totalProjects,
        activeProjects,
        completedProjects,
      },
      activitySeries: dayBuckets,
      roleDistribution,
      recentLogs,
      recentUsers,
    });
  } catch (err) {
    return serverError(err);
  }
}
