'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  Field,
  Flex,
  Grid,
  GridItem,
  Heading,
  IconButton,
  Input,
  Portal,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Textarea,
  chakra,
} from '@chakra-ui/react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ensureAdminBaselinePermissions, hasPermission } from '../lib/rbac';
import type { AuthUser, PermissionItem, RoleSummary } from '../types';

interface RolesViewProps {
  currentUser: AuthUser;
  onPermissionsChanged: () => Promise<void>;
}

const ADMIN_LOCKED_PERMS = new Set([
  'dashboard.view',
  'users.read',
  'users.update',
  'roles.read',
  'roles.manage',
  'audit.read',
  'profile.edit',
]);

export function RolesView({ currentUser, onPermissionsChanged }: RolesViewProps) {
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [catalog, setCatalog] = useState<PermissionItem[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftPermissions, setDraftPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const canManage = hasPermission(currentUser.permissions, 'roles.manage');

  async function loadRoles(preferId?: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ roles: RoleSummary[]; permissionsCatalog: PermissionItem[] }>('/api/roles');
      setRoles(res.roles);
      setCatalog(res.permissionsCatalog);
      const nextSelected =
        res.roles.find((r) => r.id === (preferId || selectedRoleId)) || res.roles[0] || null;
      if (nextSelected) {
        setSelectedRoleId(nextSelected.id);
        setDraftName(nextSelected.name);
        setDraftDescription(nextSelected.description);
        setDraftPermissions(nextSelected.permissions);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar peran.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId],
  );

  const groupedCatalog = useMemo(() => {
    const order = ['Dashboard', 'Pengguna', 'Peran & Izin', 'Aktivitas', 'Akun & Profil'];
    const groups = new Map<string, PermissionItem[]>();
    for (const item of catalog) {
      const list = groups.get(item.module) || [];
      list.push(item);
      groups.set(item.module, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => {
      const idxA = order.indexOf(a);
      const idxB = order.indexOf(b);
      return (idxA === -1 ? 99 : idxA) - (idxB === -1 ? 99 : idxB);
    });
  }, [catalog]);

  const isDirty = useMemo(() => {
    if (!selectedRole) return false;
    if (draftName.trim() !== selectedRole.name) return true;
    if (draftDescription.trim() !== selectedRole.description) return true;
    const orig = [...selectedRole.permissions].sort().join(',');
    const draft = [...draftPermissions].sort().join(',');
    return orig !== draft;
  }, [selectedRole, draftName, draftDescription, draftPermissions]);

  function selectRole(role: RoleSummary) {
    setSelectedRoleId(role.id);
    setDraftName(role.name);
    setDraftDescription(role.description);
    setDraftPermissions(role.permissions);
    setNotice(null);
    setError(null);
  }

  function togglePermission(code: string) {
    if (!canManage || !selectedRole) return;
    if (selectedRole.slug === 'admin' && ADMIN_LOCKED_PERMS.has(code)) return;

    setDraftPermissions((prev) => {
      const next = prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code];
      return ensureAdminBaselinePermissions(selectedRole.slug, next);
    });
    setNotice(null);
  }

  async function handleSaveRole() {
    if (!selectedRole || !canManage) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ role: RoleSummary }>(`/api/roles/${selectedRole.id}`, {
        method: 'PATCH',
        body: {
          name: draftName.trim(),
          description: draftDescription.trim(),
          permissions: draftPermissions,
        },
      });
      setRoles((prev) => prev.map((r) => (r.id === res.role.id ? res.role : r)));
      setDraftName(res.role.name);
      setDraftDescription(res.role.description);
      setDraftPermissions(res.role.permissions);
      setNotice(`Perubahan pada peran "${res.role.name}" berhasil disimpan.`);
      await onPermissionsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan peran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: FormEvent) {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const res = await apiRequest<{ role: RoleSummary }>('/api/roles', {
        method: 'POST',
        body: {
          name: newRoleName.trim(),
          description: newRoleDesc.trim(),
          permissions: ['dashboard.view', 'profile.edit'],
        },
      });
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      await loadRoles(res.role.id);
      setNotice(`Peran baru "${res.role.name}" berhasil dibuat.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat peran baru.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteRole() {
    if (!selectedRole || selectedRole.isSystem || !canManage) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/roles/${selectedRole.id}`, { method: 'DELETE' });
      setNotice(`Peran "${selectedRole.name}" telah dihapus.`);
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus peran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Stack gap="6">
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        align={{ base: 'flex-start', sm: 'flex-end' }}
        justify="space-between"
        gap="4"
      >
        <Box>
          <Heading as="h1" fontSize="2xl" fontWeight="semibold" letterSpacing="tight" color="fg.default">
            Peran & Hak Akses
          </Heading>
          <Text fontSize="sm" color="fg.muted" mt="1">
            Atur izin granular setiap peran untuk mengendalikan akses ke fitur dashboard dan API.
          </Text>
        </Box>

        {canManage && (
          <Button
            type="button"
            size="sm"
            bg="action.primary"
            color="action.primaryFg"
            _hover={{ bg: 'action.primaryHover' }}
            borderRadius="lg"
            onClick={() => setCreateOpen(true)}
            whiteSpace="nowrap"
          >
            <Plus size={16} />
            <span>Tambah Peran</span>
          </Button>
        )}
      </Flex>

      {error && (
        <Alert.Root
          status="error"
          borderRadius="lg"
          bg="status.dangerBg"
          borderWidth="1px"
          borderColor="status.dangerBorder"
          color="status.danger"
          fontSize="sm"
          p="4"
        >
          <Alert.Description>{error}</Alert.Description>
        </Alert.Root>
      )}

      {notice && (
        <Alert.Root
          role="status"
          status="success"
          borderRadius="lg"
          bg="status.successBg"
          borderWidth="1px"
          borderColor="status.successBorder"
          color="status.active"
          fontSize="sm"
          p="4"
        >
          <Check size={16} />
          <Alert.Description>{notice}</Alert.Description>
        </Alert.Root>
      )}

      {loading && roles.length === 0 ? (
        <Grid templateColumns={{ base: '1fr', lg: 'repeat(12, 1fr)' }} gap="4">
          <GridItem colSpan={{ lg: 4 }}>
            <Skeleton h="288px" borderRadius="xl" />
          </GridItem>
          <GridItem colSpan={{ lg: 8 }}>
            <Skeleton h="384px" borderRadius="xl" />
          </GridItem>
        </Grid>
      ) : (
        <Grid templateColumns={{ base: '1fr', lg: 'repeat(12, 1fr)' }} gap="4" alignItems="start">
          {/* Role List */}
          <GridItem colSpan={{ lg: 4 }}>
            <Box
              borderRadius="xl"
              bg="bg.surface"
              borderWidth="1px"
              borderColor="border.default"
              overflow="hidden"
            >
              <Box px="4" py="3" borderBottomWidth="1px" borderColor="border.default">
                <Text fontSize="xs" fontWeight="medium" color="fg.muted">
                  Daftar Peran ({roles.length})
                </Text>
              </Box>
              <Box>
                {roles.map((role, idx) => {
                  const isActive = role.id === selectedRoleId;
                  return (
                    <chakra.button
                      key={role.id}
                      type="button"
                      display="block"
                      w="full"
                      textAlign="left"
                      px="4"
                      py="3.5"
                      cursor="pointer"
                      borderTopWidth={idx === 0 ? '0' : '1px'}
                      borderColor="border.row"
                      bg={isActive ? 'bg.subtle' : 'transparent'}
                      _hover={!isActive ? { bg: 'bg.hover' } : undefined}
                      transition="background 0.15s ease"
                      onClick={() => selectRole(role)}
                    >
                      <Flex align="baseline" justify="space-between" gap="2">
                        <Text fontSize="sm" fontWeight="semibold" color="fg.default" truncate>
                          {role.name}
                        </Text>
                        <Text
                          fontSize="xs"
                          fontFamily="mono"
                          fontVariantNumeric="tabular-nums"
                          color="fg.muted"
                          flexShrink={0}
                        >
                          {role.userCount} akun
                        </Text>
                      </Flex>
                      <Text fontSize="xs" color="fg.muted" mt="1" lineClamp={1}>
                        {role.isSystem ? 'Peran sistem' : 'Peran kustom'} · {role.permissions.length} izin aktif
                      </Text>
                    </chakra.button>
                  );
                })}
              </Box>
            </Box>
          </GridItem>

          {/* Permission Matrix */}
          {selectedRole && (
            <GridItem colSpan={{ lg: 8 }}>
              <Box
                borderRadius="xl"
                bg="bg.surface"
                borderWidth="1px"
                borderColor="border.default"
                overflow="hidden"
              >
                <Stack p={{ base: '5', sm: '6' }} borderBottomWidth="1px" borderColor="border.default" gap="4">
                  <Flex
                    direction={{ base: 'column', sm: 'row' }}
                    align={{ sm: 'flex-start' }}
                    justify="space-between"
                    gap="3"
                  >
                    <Box>
                      <Text fontSize="xs" color="fg.muted">
                        {selectedRole.isSystem ? 'Peran bawaan sistem' : 'Peran kustom'}
                        <Text as="span" mx="1.5" aria-hidden="true">
                          ·
                        </Text>
                        <Text as="span" fontFamily="mono">
                          {selectedRole.slug}
                        </Text>
                      </Text>
                      <Heading as="h2" fontSize="lg" fontWeight="semibold" color="fg.default" mt="0.5">
                        {selectedRole.name}
                      </Heading>
                    </Box>

                    {canManage && !selectedRole.isSystem && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        borderRadius="lg"
                        borderColor="status.dangerBorder"
                        color="status.danger"
                        _hover={{ bg: 'status.dangerBg' }}
                        disabled={saving || selectedRole.userCount > 0}
                        title={
                          selectedRole.userCount > 0
                            ? 'Masih ada pengguna dengan peran ini'
                            : 'Hapus peran kustom'
                        }
                        onClick={() => void handleDeleteRole()}
                        whiteSpace="nowrap"
                      >
                        <Trash2 size={14} />
                        <span>Hapus Peran</span>
                      </Button>
                    )}
                  </Flex>

                  <SimpleGrid columns={{ base: 1, sm: 3 }} gap="3">
                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.muted">
                        Nama Peran
                      </Field.Label>
                      <Input
                        id="role-edit-name"
                        type="text"
                        size="sm"
                        disabled={!canManage}
                        value={draftName}
                        onChange={(e) => {
                          setDraftName(e.target.value);
                          setNotice(null);
                        }}
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                      />
                    </Field.Root>
                    <Box gridColumn={{ sm: 'span 2' }}>
                      <Field.Root>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.muted">
                          Deskripsi Singkat
                        </Field.Label>
                        <Input
                          id="role-edit-desc"
                          type="text"
                          size="sm"
                          disabled={!canManage}
                          value={draftDescription}
                          onChange={(e) => {
                            setDraftDescription(e.target.value);
                            setNotice(null);
                          }}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                    </Box>
                  </SimpleGrid>
                </Stack>

                <Box>
                  {groupedCatalog.map(([moduleName, perms], groupIdx) => (
                    <Box
                      key={moduleName}
                      p={{ base: '5', sm: '6' }}
                      borderTopWidth={groupIdx === 0 ? '0' : '1px'}
                      borderColor="border.row"
                    >
                      <Heading as="h3" fontSize="xs" fontWeight="semibold" color="fg.muted" mb="3">
                        {moduleName}
                      </Heading>
                      <Stack gap="3">
                        {perms.map((perm) => {
                          const checked = draftPermissions.includes(perm.code);
                          const locked =
                            selectedRole.slug === 'admin' && ADMIN_LOCKED_PERMS.has(perm.code);
                          return (
                            <Checkbox.Root
                              key={perm.code}
                              checked={checked}
                              disabled={!canManage || locked}
                              onCheckedChange={() => togglePermission(perm.code)}
                              colorPalette="blue"
                              w="full"
                              alignItems="flex-start"
                              justifyContent="space-between"
                              gap="4"
                              aria-label={`${perm.label} untuk peran ${selectedRole.name}`}
                            >
                              <Checkbox.HiddenInput />
                              <Box flex="1">
                                <Text fontSize="sm" fontWeight="medium" color="fg.default">
                                  {perm.label}
                                  {locked && (
                                    <Text as="span" ml="2" fontSize="xs" fontWeight="normal" color="fg.subtle">
                                      (Terkunci)
                                    </Text>
                                  )}
                                </Text>
                                <Text fontSize="xs" color="fg.muted" mt="0.5">
                                  {perm.description}
                                </Text>
                              </Box>
                              <Checkbox.Control mt="1" flexShrink={0} />
                            </Checkbox.Root>
                          );
                        })}
                      </Stack>
                    </Box>
                  ))}
                </Box>

                {canManage && (
                  <Flex
                    px={{ base: '5', sm: '6' }}
                    py="4"
                    borderTopWidth="1px"
                    borderColor="border.default"
                    bg="bg.footer"
                    align="center"
                    justify="space-between"
                    gap="4"
                  >
                    <Text fontSize="xs" color="fg.muted">
                      {isDirty
                        ? 'Ada perubahan izin yang belum disimpan.'
                        : 'Semua konfigurasi izin sudah tersimpan.'}
                    </Text>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!isDirty || saving}
                      loading={saving}
                      loadingText="Menyimpan..."
                      bg="action.primary"
                      color="action.primaryFg"
                      _hover={{ bg: 'action.primaryHover' }}
                      borderRadius="lg"
                      onClick={() => void handleSaveRole()}
                      whiteSpace="nowrap"
                    >
                      Simpan Perubahan
                    </Button>
                  </Flex>
                )}
              </Box>
            </GridItem>
          )}
        </Grid>
      )}

      {/* Create Role Modal */}
      <Dialog.Root
        open={createOpen}
        onOpenChange={(e) => {
          if (!e.open) setCreateOpen(false);
        }}
        placement="center"
      >
        <Portal>
          <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
          <Dialog.Positioner p="4">
            <Dialog.Content
              w="full"
              maxW="md"
              borderRadius="xl"
              bg="bg.surface"
              borderWidth="1px"
              borderColor="border.default"
              boxShadow="xl"
              overflow="hidden"
            >
              <Dialog.Header
                px="5"
                py="4"
                borderBottomWidth="1px"
                borderColor="border.default"
                display="flex"
                alignItems="center"
                justifyContent="space-between"
              >
                <Dialog.Title fontSize="md" fontWeight="semibold" color="fg.default">
                  Tambah Peran Kustom
                </Dialog.Title>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label="Tutup dialog tambah peran"
                  color="fg.muted"
                  _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                  onClick={() => setCreateOpen(false)}
                >
                  <X size={16} />
                </IconButton>
              </Dialog.Header>

              <Box as="form" onSubmit={handleCreateRole}>
                <Dialog.Body p="5">
                  <Stack gap="4">
                    <Field.Root required>
                      <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                        Nama Peran
                      </Field.Label>
                      <Input
                        id="new-role-name"
                        type="text"
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        placeholder="Contoh: Auditor Keuangan"
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                        Deskripsi
                      </Field.Label>
                      <Textarea
                        id="new-role-desc"
                        rows={3}
                        value={newRoleDesc}
                        onChange={(e) => setNewRoleDesc(e.target.value)}
                        placeholder="Jelaskan tanggung jawab dan batasan akses peran ini."
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                        resize="none"
                      />
                    </Field.Root>
                  </Stack>
                </Dialog.Body>

                <Dialog.Footer
                  px="5"
                  py="3.5"
                  borderTopWidth="1px"
                  borderColor="border.default"
                  bg="bg.footer"
                  gap="2"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    borderRadius="lg"
                    borderColor="border.input"
                    color="fg.secondary"
                    _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                    onClick={() => setCreateOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    loading={creating}
                    loadingText="Membuat..."
                    bg="action.primary"
                    color="action.primaryFg"
                    _hover={{ bg: 'action.primaryHover' }}
                    borderRadius="lg"
                  >
                    Buat Peran
                  </Button>
                </Dialog.Footer>
              </Box>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  );
}
