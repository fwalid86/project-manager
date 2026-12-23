import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampProgress,
  computeWorkspaceMetrics,
  filterProjects,
  generateProjectCode,
  isProjectOverdue,
  normalizeAssigneeIds,
  validateProjectInput,
  validateWorkspaceInput,
} from './workspace';
import type { ProjectItem } from '../types';

function makeProject(overrides: Partial<ProjectItem>): ProjectItem {
  return {
    id: 'prj_1',
    workspaceId: 'ws_1',
    code: 'OPS-01',
    name: 'Integrasi Gudang',
    description: 'Menyatukan stok cabang utama.',
    status: 'active',
    priority: 'high',
    progress: 50,
    startDate: '2026-12-01',
    dueDate: '2026-12-30',
    createdBy: 'usr_1',
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    assignees: [],
    ...overrides,
  };
}

test('validateWorkspaceInput and validateProjectInput enforce required boundaries', () => {
  assert.equal(validateWorkspaceInput({ name: 'Tim Produk', description: 'Pengembangan aplikasi.' }), null);
  assert.match(validateWorkspaceInput({ name: 'A' }) || '', /minimal 2 karakter/);

  assert.equal(
    validateProjectInput({
      name: 'Redesain Portal',
      code: 'PRD-01',
      progress: 40,
      startDate: '2026-12-01',
      dueDate: '2026-12-20',
    }),
    null,
  );
  assert.match(
    validateProjectInput({ name: 'X' }) || '',
    /minimal 2 karakter/,
  );
  assert.match(
    validateProjectInput({ name: 'Valid', startDate: '2026-12-20', dueDate: '2026-12-10' }) || '',
    /lebih awal/,
  );
  assert.match(
    validateProjectInput({ name: 'Valid', progress: 120 }) || '',
    /0 dan 100/,
  );
});

test('normalizeAssigneeIds trims and deduplicates ids cleanly', () => {
  assert.deepEqual(normalizeAssigneeIds([' u1 ', 'u2', 'u1', '', '  ', 'u3']), ['u1', 'u2', 'u3']);
  assert.deepEqual(normalizeAssigneeIds(undefined), []);
});

test('generateProjectCode avoids collisions with existing codes', () => {
  const first = generateProjectCode('Operasional Pusat', []);
  assert.equal(first, 'OPP-01');
  const second = generateProjectCode('Operasional Pusat', ['OPP-01', 'OPP-02']);
  assert.equal(second, 'OPP-03');
  assert.equal(clampProgress(-10), 0);
  assert.equal(clampProgress(135), 100);
});

test('computeWorkspaceMetrics aggregates counts, progress, overdue, and unique assignees', () => {
  const alice = { id: 'u1', name: 'Alice', email: 'a@k.id', department: 'Ops', jobTitle: 'Lead', avatarUrl: '', status: 'active' as const };
  const budi = { id: 'u2', name: 'Budi', email: 'b@k.id', department: 'Dev', jobTitle: 'Eng', avatarUrl: '', status: 'active' as const };
  const projects: ProjectItem[] = [
    makeProject({ id: 'p1', status: 'active', progress: 60, dueDate: '2026-12-10', assignees: [alice, budi] }),
    makeProject({ id: 'p2', status: 'completed', progress: 100, dueDate: '2026-12-05', assignees: [alice] }),
    makeProject({ id: 'p3', status: 'planned', progress: 20, dueDate: '2026-12-30', assignees: [] }),
  ];

  const metrics = computeWorkspaceMetrics(projects, '2026-12-23');
  assert.equal(metrics.totalProjects, 3);
  assert.equal(metrics.activeProjects, 1);
  assert.equal(metrics.completedProjects, 1);
  assert.equal(metrics.plannedProjects, 1);
  assert.equal(metrics.overdueProjects, 1);
  assert.equal(metrics.uniqueMemberCount, 2);
  assert.equal(metrics.avgProgress, 60);
  assert.equal(isProjectOverdue('2026-12-10', 'active', '2026-12-23'), true);
  assert.equal(isProjectOverdue('2026-12-10', 'completed', '2026-12-23'), false);
});

test('filterProjects filters by search, status, priority, and assignee', () => {
  const alice = { id: 'u1', name: 'Nadia Kusuma', email: 'n@k.id', department: 'Ops', jobTitle: 'Lead', avatarUrl: '', status: 'active' as const };
  const budi = { id: 'u2', name: 'Dimas Saputra', email: 'd@k.id', department: 'Dev', jobTitle: 'Eng', avatarUrl: '', status: 'active' as const };
  const list: ProjectItem[] = [
    makeProject({ id: 'p1', code: 'PRD-01', name: 'Aplikasi Kasir', status: 'active', priority: 'urgent', assignees: [alice] }),
    makeProject({ id: 'p2', code: 'PRD-02', name: 'Audit Keamanan', status: 'completed', priority: 'high', assignees: [alice, budi] }),
  ];

  assert.equal(filterProjects(list, { search: 'dimas' }).length, 1);
  assert.equal(filterProjects(list, { status: 'active' })[0].id, 'p1');
  assert.equal(filterProjects(list, { priority: 'high' })[0].id, 'p2');
  assert.equal(filterProjects(list, { assigneeId: 'u2' })[0].id, 'p2');
  assert.equal(filterProjects(list, { assigneeId: 'u1' }).length, 2);
});
