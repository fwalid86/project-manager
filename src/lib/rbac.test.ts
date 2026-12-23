import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canEditOrDeleteUser,
  computeRoleDistribution,
  ensureAdminBaselinePermissions,
  hasAnyPermission,
  hasPermission,
} from './rbac';

test('hasPermission and hasAnyPermission evaluate permissions strictly', () => {
  const perms = ['dashboard.view', 'users.read'];
  assert.equal(hasPermission(perms, 'users.read'), true);
  assert.equal(hasPermission(perms, 'users.delete'), false);
  assert.equal(hasPermission(null, 'dashboard.view'), false);
  assert.equal(hasAnyPermission(perms, ['roles.manage', 'users.read']), true);
  assert.equal(hasAnyPermission(perms, ['roles.manage', 'audit.read']), false);
});

test('ensureAdminBaselinePermissions locks core permissions for admin role only', () => {
  const adminPerms = ensureAdminBaselinePermissions('admin', ['dashboard.view']);
  assert.equal(adminPerms.includes('roles.manage'), true);
  assert.equal(adminPerms.includes('users.update'), true);
  assert.equal(adminPerms.includes('audit.read'), true);

  const editorPerms = ensureAdminBaselinePermissions('editor', ['dashboard.view']);
  assert.deepEqual(editorPerms, ['dashboard.view']);
});

test('canEditOrDeleteUser prevents self-deletion and last-admin deletion', () => {
  const selfDelete = canEditOrDeleteUser({
    actorId: 'u1',
    actorPermissions: ['users.delete'],
    targetId: 'u1',
    targetRoleSlug: 'admin',
    action: 'delete',
    activeAdminCount: 2,
    targetStatus: 'active',
  });
  assert.equal(selfDelete.allowed, false);

  const lastAdminDelete = canEditOrDeleteUser({
    actorId: 'u2',
    actorPermissions: ['users.delete'],
    targetId: 'u1',
    targetRoleSlug: 'admin',
    action: 'delete',
    activeAdminCount: 1,
    targetStatus: 'active',
  });
  assert.equal(lastAdminDelete.allowed, false);

  const allowedDelete = canEditOrDeleteUser({
    actorId: 'u1',
    actorPermissions: ['users.delete'],
    targetId: 'u2',
    targetRoleSlug: 'editor',
    action: 'delete',
    activeAdminCount: 1,
    targetStatus: 'active',
  });
  assert.equal(allowedDelete.allowed, true);
});

test('computeRoleDistribution handles populated and empty role lists', () => {
  const empty = computeRoleDistribution([{ slug: 'admin', name: 'Admin', userCount: 0 }]);
  assert.equal(empty[0].percentage, 0);

  const filled = computeRoleDistribution([
    { slug: 'admin', name: 'Administrator', userCount: 1 },
    { slug: 'editor', name: 'Editor', userCount: 3 },
  ]);
  assert.equal(filled[0].percentage, 25);
  assert.equal(filled[1].percentage, 75);
});
