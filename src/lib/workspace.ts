import type {
  ProjectItem,
  ProjectPriority,
  ProjectStatus,
  WorkspaceColor,
  WorkspaceStatus,
} from '../types';

export const WORKSPACE_STATUS_LABELS: Record<WorkspaceStatus, string> = {
  active: 'Aktif',
  archived: 'Diarsipkan',
};

export const WORKSPACE_STATUS_CLASS: Record<WorkspaceStatus, string> = {
  active: 'text-emerald-700 dark:text-emerald-400',
  archived: 'text-slate-500 dark:text-slate-400',
};

export const WORKSPACE_STATUS_COLOR: Record<WorkspaceStatus, string> = {
  active: 'status.active',
  archived: 'fg.muted',
};

export const WORKSPACE_COLOR_OPTIONS: Array<{
  value: WorkspaceColor;
  label: string;
  surfaceClass: string;
  swatchClass: string;
  surfaceBg: { base: string; _dark: string };
  swatchBg: string;
}> = [
  {
    value: 'slate',
    label: 'Abu Gelap',
    surfaceClass: 'bg-slate-900 text-white dark:bg-slate-700 dark:text-white',
    swatchClass: 'bg-slate-800',
    surfaceBg: { base: '#0F172A', _dark: '#334155' },
    swatchBg: '#1E293B',
  },
  {
    value: 'blue',
    label: 'Biru',
    surfaceClass: 'bg-blue-600 text-white dark:bg-blue-500 dark:text-white',
    swatchClass: 'bg-blue-600',
    surfaceBg: { base: '#2563EB', _dark: '#3B82F6' },
    swatchBg: '#2563EB',
  },
  {
    value: 'emerald',
    label: 'Hijau',
    surfaceClass: 'bg-emerald-700 text-white dark:bg-emerald-600 dark:text-white',
    swatchClass: 'bg-emerald-600',
    surfaceBg: { base: '#047857', _dark: '#059669' },
    swatchBg: '#059669',
  },
  {
    value: 'amber',
    label: 'Amber',
    surfaceClass: 'bg-amber-600 text-white dark:bg-amber-500 dark:text-white',
    swatchClass: 'bg-amber-600',
    surfaceBg: { base: '#D97706', _dark: '#F59E0B' },
    swatchBg: '#D97706',
  },
  {
    value: 'rose',
    label: 'Merah',
    surfaceClass: 'bg-rose-700 text-white dark:bg-rose-600 dark:text-white',
    swatchClass: 'bg-rose-600',
    surfaceBg: { base: '#BE123C', _dark: '#E11D48' },
    swatchBg: '#E11D48',
  },
];

export function getWorkspaceColorClass(color: string): string {
  const found = WORKSPACE_COLOR_OPTIONS.find((item) => item.value === color);
  return found ? found.surfaceClass : WORKSPACE_COLOR_OPTIONS[0].surfaceClass;
}

export function getWorkspaceColorBg(color: string): { base: string; _dark: string } {
  const found = WORKSPACE_COLOR_OPTIONS.find((item) => item.value === color);
  return found ? found.surfaceBg : WORKSPACE_COLOR_OPTIONS[0].surfaceBg;
}

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Direncanakan',
  active: 'Berjalan',
  on_hold: 'Ditahan',
  completed: 'Selesai',
};

export const PROJECT_STATUS_CLASS: Record<ProjectStatus, string> = {
  planned: 'text-slate-600 dark:text-slate-400',
  active: 'text-blue-700 dark:text-blue-400',
  on_hold: 'text-amber-700 dark:text-amber-400',
  completed: 'text-emerald-700 dark:text-emerald-400',
};

export const PROJECT_STATUS_COLOR: Record<ProjectStatus, string> = {
  planned: 'fg.secondary',
  active: 'status.progress',
  on_hold: 'status.warning',
  completed: 'status.active',
};

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  low: 'Rendah',
  medium: 'Sedang',
  high: 'Tinggi',
  urgent: 'Mendesak',
};

export const PROJECT_PRIORITY_CLASS: Record<ProjectPriority, string> = {
  low: 'text-slate-500 dark:text-slate-400',
  medium: 'text-slate-700 dark:text-slate-300',
  high: 'text-amber-700 dark:text-amber-400',
  urgent: 'text-red-700 dark:text-red-400',
};

export const PROJECT_PRIORITY_COLOR: Record<ProjectPriority, string> = {
  low: 'fg.muted',
  medium: 'fg.secondary',
  high: 'status.warning',
  urgent: 'status.danger',
};

export function normalizeAssigneeIds(ids: readonly string[] | null | undefined): string[] {
  if (!ids || ids.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result;
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function generateProjectCode(workspaceName: string, existingCodes: readonly string[] = []): string {
  const letters = workspaceName
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  let prefix = 'PRJ';
  if (letters.length >= 2) {
    prefix = `${letters[0][0]}${letters[1][0]}${letters[2]?.[0] || letters[0][1] || 'X'}`.slice(0, 3);
  } else if (letters.length === 1 && letters[0].length >= 2) {
    prefix = letters[0].slice(0, 3);
  }
  prefix = prefix.padEnd(3, 'X').toUpperCase();

  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()));
  let seq = 1;
  while (seq < 1000) {
    const candidate = `${prefix}-${String(seq).padStart(2, '0')}`;
    if (!used.has(candidate)) return candidate;
    seq += 1;
  }
  return `${prefix}-${Date.now().toString().slice(-4)}`;
}

export function validateWorkspaceInput(input: {
  name: string;
  description?: string;
}): string | null {
  const name = input.name.trim();
  if (name.length < 2) return 'Nama workspace minimal 2 karakter.';
  if (name.length > 80) return 'Nama workspace maksimal 80 karakter.';
  if (input.description && input.description.trim().length > 320) {
    return 'Deskripsi workspace maksimal 320 karakter.';
  }
  return null;
}

export function validateProjectInput(input: {
  name: string;
  code?: string;
  description?: string;
  progress?: number;
  startDate?: string;
  dueDate?: string;
}): string | null {
  const name = input.name.trim();
  if (name.length < 2) return 'Nama projek minimal 2 karakter.';
  if (name.length > 100) return 'Nama projek maksimal 100 karakter.';
  if (input.code && input.code.trim().length > 20) {
    return 'Kode projek maksimal 20 karakter.';
  }
  if (input.description && input.description.trim().length > 500) {
    return 'Deskripsi projek maksimal 500 karakter.';
  }
  if (input.progress !== undefined && (!Number.isFinite(input.progress) || input.progress < 0 || input.progress > 100)) {
    return 'Progres harus berada di antara 0 dan 100%.';
  }
  if (input.startDate && input.dueDate && input.dueDate < input.startDate) {
    return 'Tenggat waktu tidak boleh lebih awal dari tanggal mulai.';
  }
  return null;
}

export interface WorkspaceProjectMetrics {
  totalProjects: number;
  plannedProjects: number;
  activeProjects: number;
  onHoldProjects: number;
  completedProjects: number;
  avgProgress: number;
  overdueProjects: number;
  uniqueMemberCount: number;
}

export function computeWorkspaceMetrics(
  projects: readonly Pick<ProjectItem, 'status' | 'progress' | 'dueDate' | 'assignees'>[],
  todayIso: string = new Date().toISOString().slice(0, 10),
): WorkspaceProjectMetrics {
  let plannedProjects = 0;
  let activeProjects = 0;
  let onHoldProjects = 0;
  let completedProjects = 0;
  let progressSum = 0;
  let overdueProjects = 0;
  const memberIds = new Set<string>();

  for (const project of projects) {
    if (project.status === 'planned') plannedProjects += 1;
    else if (project.status === 'active') activeProjects += 1;
    else if (project.status === 'on_hold') onHoldProjects += 1;
    else if (project.status === 'completed') completedProjects += 1;

    progressSum += clampProgress(project.progress);

    if (project.dueDate && project.status !== 'completed' && project.dueDate < todayIso) {
      overdueProjects += 1;
    }

    for (const member of project.assignees) {
      memberIds.add(member.id);
    }
  }

  const totalProjects = projects.length;
  return {
    totalProjects,
    plannedProjects,
    activeProjects,
    onHoldProjects,
    completedProjects,
    avgProgress: totalProjects === 0 ? 0 : Math.round(progressSum / totalProjects),
    overdueProjects,
    uniqueMemberCount: memberIds.size,
  };
}

export function filterProjects(
  projects: readonly ProjectItem[],
  filters: {
    search?: string;
    status?: 'all' | ProjectStatus;
    priority?: 'all' | ProjectPriority;
    assigneeId?: string;
  },
): ProjectItem[] {
  const query = (filters.search || '').trim().toLowerCase();
  const status = filters.status || 'all';
  const priority = filters.priority || 'all';
  const assigneeId = (filters.assigneeId || 'all').trim();

  return projects.filter((project) => {
    if (status !== 'all' && project.status !== status) return false;
    if (priority !== 'all' && project.priority !== priority) return false;
    if (assigneeId && assigneeId !== 'all') {
      const assigned = project.assignees.some((member) => member.id === assigneeId);
      if (!assigned) return false;
    }
    if (query) {
      const inName = project.name.toLowerCase().includes(query);
      const inCode = project.code.toLowerCase().includes(query);
      const inDesc = project.description.toLowerCase().includes(query);
      const inAssignee = project.assignees.some((m) => m.name.toLowerCase().includes(query));
      if (!inName && !inCode && !inDesc && !inAssignee) return false;
    }
    return true;
  });
}

export function formatShortDateId(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00Z` : dateStr;
  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(parsed));
}

export function isProjectOverdue(
  dueDate: string | null | undefined,
  status: ProjectStatus,
  todayIso: string = new Date().toISOString().slice(0, 10),
): boolean {
  if (!dueDate || status === 'completed') return false;
  return dueDate < todayIso;
}
