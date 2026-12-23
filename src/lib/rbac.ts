export const PERMISSION_CODES = [
  'dashboard.view',
  'workspaces.read',
  'workspaces.manage',
  'projects.manage',
  'users.read',
  'users.create',
  'users.update',
  'users.delete',
  'roles.read',
  'roles.manage',
  'audit.read',
  'profile.edit',
] as const;

export type PermissionCode = (typeof PERMISSION_CODES)[number];

export interface RoleDistributionInput {
  slug: string;
  name: string;
  userCount: number;
}

export interface RoleDistributionResult {
  roleSlug: string;
  roleName: string;
  count: number;
  percentage: number;
}

export function hasPermission(userPermissions: readonly string[] | null | undefined, required: string): boolean {
  if (!userPermissions || userPermissions.length === 0) return false;
  return userPermissions.includes(required);
}

export function hasAnyPermission(userPermissions: readonly string[] | null | undefined, required: readonly string[]): boolean {
  if (!userPermissions || userPermissions.length === 0) return false;
  return required.some((perm) => userPermissions.includes(perm));
}

export function isPrivilegedRoleSlug(roleSlug: string): boolean {
  return roleSlug === 'admin';
}

export function ensureAdminBaselinePermissions(roleSlug: string, permissionCodes: string[]): string[] {
  const unique = Array.from(new Set(permissionCodes));
  if (roleSlug !== 'admin') return unique;
  const requiredForAdmin: PermissionCode[] = [
    'dashboard.view',
    'workspaces.read',
    'workspaces.manage',
    'projects.manage',
    'users.read',
    'users.update',
    'roles.read',
    'roles.manage',
    'audit.read',
    'profile.edit',
  ];
  for (const code of requiredForAdmin) {
    if (!unique.includes(code)) unique.push(code);
  }
  return unique;
}

export function canEditOrDeleteUser(params: {
  actorId: string;
  actorPermissions: readonly string[];
  targetId: string;
  targetRoleSlug: string;
  action: 'update' | 'delete';
  activeAdminCount: number;
  targetStatus: 'active' | 'inactive' | 'suspended';
}): { allowed: boolean; reason?: string } {
  const { actorId, actorPermissions, targetId, targetRoleSlug, action, activeAdminCount, targetStatus } = params;
  const needed = action === 'delete' ? 'users.delete' : 'users.update';
  if (!hasPermission(actorPermissions, needed)) {
    return { allowed: false, reason: 'Anda tidak memiliki izin untuk tindakan ini.' };
  }
  if (action === 'delete' && actorId === targetId) {
    return { allowed: false, reason: 'Anda tidak dapat menghapus akun Anda sendiri.' };
  }
  if (action === 'delete' && targetRoleSlug === 'admin' && targetStatus === 'active' && activeAdminCount <= 1) {
    return { allowed: false, reason: 'Setidaknya harus ada satu Administrator aktif.' };
  }
  return { allowed: true };
}

export function computeRoleDistribution(roles: readonly RoleDistributionInput[]): RoleDistributionResult[] {
  const total = roles.reduce((sum, role) => sum + Math.max(0, role.userCount), 0);
  return roles.map((role) => {
    const count = Math.max(0, role.userCount);
    const percentage = total === 0 ? 0 : Math.round((count / total) * 100);
    return {
      roleSlug: role.slug,
      roleName: role.name,
      count,
      percentage,
    };
  });
}

export const STATUS_LABELS_ID: Record<'active' | 'inactive' | 'suspended', string> = {
  active: 'Aktif',
  inactive: 'Nonaktif',
  suspended: 'Ditangguhkan',
};

export const STATUS_TEXT_CLASS: Record<'active' | 'inactive' | 'suspended', string> = {
  active: 'text-emerald-700 dark:text-emerald-400',
  inactive: 'text-slate-500 dark:text-slate-400',
  suspended: 'text-amber-700 dark:text-amber-400',
};

export const STATUS_COLOR_TOKEN: Record<'active' | 'inactive' | 'suspended', string> = {
  active: 'status.active',
  inactive: 'fg.muted',
  suspended: 'status.warning',
};
