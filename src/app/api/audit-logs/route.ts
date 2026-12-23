import { NextResponse } from 'next/server';
import { db, initSchema } from '@/server/db';
import { requireAuth } from '@/server/auth';
import { serverError } from '@/server/queries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    initSchema();
    const auth = requireAuth(req, 'audit.read');
    if (auth.error) return auth.error;

    const url = new URL(req.url);
    const search = (url.searchParams.get('search') || '').trim().toLowerCase();
    const severity = (url.searchParams.get('severity') || '').trim();
    const limit = Math.min(200, Math.max(10, Number(url.searchParams.get('limit')) || 50));

    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push('(LOWER(actor_name) LIKE ? OR LOWER(actor_email) LIKE ? OR LOWER(action) LIKE ? OR LOWER(details) LIKE ?)');
      params.push(like, like, like, like);
    }
    if (severity && severity !== 'all' && ['info', 'warning', 'critical'].includes(severity)) {
      clauses.push('severity = ?');
      params.push(severity);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    params.push(limit);

    const logs = db
      .prepare(`
        SELECT
          id, actor_user_id as actorUserId, actor_name as actorName, actor_email as actorEmail,
          action, target_type as targetType, target_id as targetId, details, severity, created_at as createdAt
        FROM audit_logs
        ${whereSql}
        ORDER BY created_at DESC
        LIMIT ?
      `)
      .all(...params);

    return NextResponse.json({ logs });
  } catch (err) {
    return serverError(err);
  }
}
