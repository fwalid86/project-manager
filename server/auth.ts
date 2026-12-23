import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { db, initSchema, newId } from './db';

export const SESSION_COOKIE_NAME = 'karsa_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface AuthenticatedContext {
  user: {
    id: string;
    name: string;
    email: string;
    roleId: string;
    roleSlug: string;
    roleName: string;
    status: 'active' | 'inactive' | 'suspended';
    department: string;
    jobTitle: string;
    phone: string;
    bio: string;
    avatarUrl: string;
    theme: 'light' | 'dark';
    timezone: string;
    notifyEmail: boolean;
    notifySecurity: boolean;
    permissions: string[];
    createdAt: string;
    updatedAt: string;
    lastLoginAt: string | null;
  };
  sessionId: string;
  usedCookieAuth: boolean;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  const expected = Buffer.from(hexDigest, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseDeviceLabel(userAgentHeader: string | null | undefined): string {
  const ua = userAgentHeader || '';
  if (!ua) return 'Peramban Web';
  let browser = 'Peramban';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Chromium\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad/i.test(ua)) os = 'iOS';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} di ${os}`;
}

export function parseCookies(cookieHeader: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawValue = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawValue);
    } catch {
      out[key] = rawValue;
    }
  }
  return out;
}

export function setSessionCookie(res: NextResponse, token: string): void {
  const maxAgeSeconds = Math.floor(SESSION_TTL_MS / 1000);
  const cookie = `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.headers.append('Set-Cookie', cookie);
}

export function clearSessionCookie(res: NextResponse): void {
  const cookie = `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
  res.headers.append('Set-Cookie', cookie);
}

export function getUserPermissionsByRoleId(roleId: string): string[] {
  initSchema();
  const rows = db
    .prepare(`
      SELECT p.code
      FROM role_permissions rp
      JOIN permissions p ON p.id = rp.permission_id
      WHERE rp.role_id = ?
      ORDER BY p.code ASC
    `)
    .all(roleId) as Array<{ code: string }>;
  return rows.map((r) => r.code);
}

export function createSession(params: {
  userId: string;
  userAgent?: string | null;
  ipAddress?: string;
}): { sessionId: string; token: string; expiresAt: string } {
  initSchema();
  const sessionId = newId('ses');
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const deviceLabel = parseDeviceLabel(params.userAgent);
  const ipAddress = (params.ipAddress || '—').slice(0, 64);

  db.prepare(`
    INSERT INTO sessions (id, user_id, token_hash, device_label, ip_address, created_at, last_seen_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(sessionId, params.userId, tokenHash, deviceLabel, ipAddress, now.toISOString(), now.toISOString(), expiresAt);

  return { sessionId, token, expiresAt };
}

export function extractTokenFromRequest(req: Request): { token: string | null; usedCookieAuth: boolean } {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 20) {
      return { token: bearer, usedCookieAuth: false };
    }
  }
  const cookies = parseCookies(req.headers.get('cookie'));
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.length >= 20) {
    return { token: cookieToken, usedCookieAuth: true };
  }
  return { token: null, usedCookieAuth: false };
}

export function resolveSessionContext(req: Request): AuthenticatedContext | null {
  initSchema();
  const { token, usedCookieAuth } = extractTokenFromRequest(req);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare(`
      SELECT
        s.id AS session_id,
        s.expires_at AS session_expires_at,
        u.id, u.name, u.email, u.role_id, u.status, u.department, u.job_title,
        u.phone, u.bio, u.avatar_url, u.theme, u.timezone, u.notify_email, u.notify_security,
        u.created_at, u.updated_at, u.last_login_at,
        r.slug AS role_slug, r.name AS role_name
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN roles r ON r.id = u.role_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!row) return null;

  const expiresAt = Date.parse(String(row.session_expires_at));
  if (Number.isNaN(expiresAt) || expiresAt < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(String(row.session_id));
    return null;
  }

  if (row.status !== 'active') {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(String(row.session_id));
    return null;
  }

  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), String(row.session_id));

  const roleId = String(row.role_id);
  const permissions = getUserPermissionsByRoleId(roleId);

  return {
    sessionId: String(row.session_id),
    usedCookieAuth,
    user: {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      roleId,
      roleSlug: String(row.role_slug),
      roleName: String(row.role_name),
      status: row.status as 'active' | 'inactive' | 'suspended',
      department: String(row.department),
      jobTitle: String(row.job_title),
      phone: String(row.phone),
      bio: String(row.bio),
      avatarUrl: String(row.avatar_url),
      theme: row.theme === 'dark' ? 'dark' : 'light',
      timezone: String(row.timezone),
      notifyEmail: Number(row.notify_email) === 1,
      notifySecurity: Number(row.notify_security) === 1,
      permissions,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      lastLoginAt: row.last_login_at ? String(row.last_login_at) : null,
    },
  };
}

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const forwardedHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || req.headers.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export function requireAuth(
  req: Request,
  permissionCode?: string,
): { ctx: AuthenticatedContext; error?: undefined } | { ctx?: undefined; error: NextResponse } {
  const ctx = resolveSessionContext(req);
  if (!ctx) {
    return {
      error: NextResponse.json(
        { error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' },
        { status: 401 },
      ),
    };
  }

  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (isMutating && ctx.usedCookieAuth) {
    const requestedWith = req.headers.get('x-requested-with');
    if (requestedWith !== 'KarsaClient' && !isSameOrigin(req)) {
      return {
        error: NextResponse.json(
          { error: 'Permintaan lintas asal ditolak demi keamanan.' },
          { status: 403 },
        ),
      };
    }
  }

  if (permissionCode && !ctx.user.permissions.includes(permissionCode)) {
    return {
      error: NextResponse.json(
        { error: 'Anda tidak memiliki hak akses untuk tindakan ini.' },
        { status: 403 },
      ),
    };
  }

  return { ctx };
}
