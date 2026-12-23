export type UserStatus = 'active' | 'inactive' | 'suspended';
export type ThemeMode = 'light' | 'dark';
export type AuditSeverity = 'info' | 'warning' | 'critical';

export interface PermissionItem {
  id: string;
  code: string;
  module: string;
  label: string;
  description: string;
}

export interface RoleSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleSlug: string;
  roleName: string;
  status: UserStatus;
  department: string;
  jobTitle: string;
  phone: string;
  bio: string;
  avatarUrl: string;
  theme: ThemeMode;
  timezone: string;
  notifyEmail: boolean;
  notifySecurity: boolean;
  permissions: string[];
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface ManagedUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleSlug: string;
  roleName: string;
  status: UserStatus;
  department: string;
  jobTitle: string;
  phone: string;
  bio: string;
  avatarUrl: string;
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface UserSession {
  id: string;
  deviceLabel: string;
  ipAddress: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface AuditLogItem {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  severity: AuditSeverity;
  createdAt: string;
}

export interface ActivitySeriesPoint {
  date: string;
  label: string;
  logins: number;
  changes: number;
  total: number;
}

export interface RoleDistributionPoint {
  roleSlug: string;
  roleName: string;
  count: number;
  percentage: number;
}

export type WorkspaceStatus = 'active' | 'archived';
export type WorkspaceColor = 'slate' | 'blue' | 'emerald' | 'amber' | 'rose';
export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'completed';
export type ProjectPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface TeamMemberOption {
  id: string;
  name: string;
  email: string;
  department: string;
  jobTitle: string;
  avatarUrl: string;
  status: UserStatus;
}

export interface WorkspaceItem {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: WorkspaceColor;
  status: WorkspaceStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  totalProjects: number;
  activeProjects: number;
  completedProjects: number;
  avgProgress: number;
  memberCount: number;
  membersPreview: TeamMemberOption[];
}

export interface ProjectItem {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  progress: number;
  startDate: string;
  dueDate: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  assignees: TeamMemberOption[];
}

export interface DashboardSummary {
  stats: {
    totalUsers: number;
    activeUsers: number;
    inactiveOrSuspended: number;
    totalRoles: number;
    activeSessions: number;
    eventsLast7Days: number;
    newUsersThisMonth: number;
    totalWorkspaces: number;
    totalProjects: number;
    activeProjects: number;
    completedProjects: number;
  };
  activitySeries: ActivitySeriesPoint[];
  roleDistribution: RoleDistributionPoint[];
  recentLogs: AuditLogItem[];
  recentUsers: Array<{
    id: string;
    name: string;
    email: string;
    roleName: string;
    department: string;
    status: UserStatus;
    avatarUrl: string;
    createdAt: string;
  }>;
}

export type AppSection = 'dashboard' | 'workspaces' | 'users' | 'roles' | 'audit' | 'profile';
export type ProfileTab = 'personal' | 'security' | 'preferences';
