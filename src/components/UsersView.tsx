'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  Field,
  Flex,
  Heading,
  HStack,
  IconButton,
  Input,
  NativeSelect,
  Portal,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { STATUS_COLOR_TOKEN, STATUS_LABELS_ID, hasPermission } from '../lib/rbac';
import { formatRelativeTimeId } from '../lib/validation';
import type { AuthUser, ManagedUser, RoleSummary, UserStatus } from '../types';
import { Avatar } from './Avatar';

interface UsersViewProps {
  currentUser: AuthUser;
}

const STATUS_TABS: Array<{ value: 'all' | UserStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'suspended', label: 'Ditangguhkan' },
  { value: 'inactive', label: 'Nonaktif' },
];

export function UsersView({ currentUser }: UsersViewProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [roles, setRoles] = useState<RoleSummary[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | UserStatus>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add / Edit dialog state
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRoleId, setFormRoleId] = useState('');
  const [formStatus, setFormStatus] = useState<UserStatus>('active');
  const [formDepartment, setFormDepartment] = useState('Operasional');
  const [formJobTitle, setFormJobTitle] = useState('Anggota Tim');
  const [formPhone, setFormPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = hasPermission(currentUser.permissions, 'users.create');
  const canUpdate = hasPermission(currentUser.permissions, 'users.update');
  const canDelete = hasPermission(currentUser.permissions, 'users.delete');
  const canAssignAdmin = hasPermission(currentUser.permissions, 'roles.manage');

  async function loadRoles() {
    try {
      const res = await apiRequest<{ roles: RoleSummary[] }>('/api/roles');
      setRoles(res.roles);
    } catch {
      // Role list fallback handled gracefully
    }
  }

  async function loadUsers(nextSearch = search, nextRole = roleFilter, nextStatus = statusFilter) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (nextSearch.trim()) qs.set('search', nextSearch.trim());
      if (nextRole !== 'all') qs.set('role', nextRole);
      if (nextStatus !== 'all') qs.set('status', nextStatus);
      const res = await apiRequest<{ users: ManagedUser[] }>(`/api/users?${qs.toString()}`);
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRoles();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers(search, roleFilter, statusFilter);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, roleFilter, statusFilter]);

  function openCreateDialog() {
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormPassword('');
    const defaultRole =
      roles.find((r) => r.slug === 'editor') ||
      roles.find((r) => r.slug === 'pengamat') ||
      roles[0];
    setFormRoleId(defaultRole?.id || '');
    setFormStatus('active');
    setFormDepartment('Operasional');
    setFormJobTitle('Anggota Tim');
    setFormPhone('');
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(user: ManagedUser) {
    setEditingUser(user);
    setFormName(user.name);
    setFormEmail(user.email);
    setFormPassword('');
    setFormRoleId(user.roleId);
    setFormStatus(user.status);
    setFormDepartment(user.department);
    setFormJobTitle(user.jobTitle);
    setFormPhone(user.phone);
    setFormError(null);
    setFormOpen(true);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (!editingUser) {
        if (formPassword.length < 8) {
          setFormError('Kata sandi awal minimal 8 karakter.');
          setSaving(false);
          return;
        }
        await apiRequest('/api/users', {
          method: 'POST',
          body: {
            name: formName.trim(),
            email: formEmail.trim(),
            password: formPassword,
            roleId: formRoleId,
            status: formStatus,
            department: formDepartment.trim() || 'Umum',
            jobTitle: formJobTitle.trim() || 'Anggota Tim',
            phone: formPhone.trim(),
          },
        });
        setNotice(`Pengguna "${formName.trim()}" berhasil ditambahkan.`);
      } else {
        const body: Record<string, unknown> = {
          name: formName.trim(),
          email: formEmail.trim(),
          roleId: formRoleId,
          status: formStatus,
          department: formDepartment.trim() || 'Umum',
          jobTitle: formJobTitle.trim() || 'Anggota Tim',
          phone: formPhone.trim(),
        };
        if (formPassword.trim()) {
          if (formPassword.trim().length < 8) {
            setFormError('Kata sandi baru minimal 8 karakter.');
            setSaving(false);
            return;
          }
          body.newPassword = formPassword.trim();
        }
        await apiRequest(`/api/users/${editingUser.id}`, {
          method: 'PATCH',
          body,
        });
        setNotice(`Data pengguna "${formName.trim()}" berhasil diperbarui.`);
      }

      setFormOpen(false);
      await loadUsers();
      await loadRoles();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan data pengguna.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/api/users/${deleteTarget.id}`, { method: 'DELETE' });
      setNotice(`Akun "${deleteTarget.name}" telah dihapus.`);
      setDeleteTarget(null);
      await loadUsers();
      await loadRoles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const availableRolesForForm = canAssignAdmin
    ? roles
    : roles.filter((r) => r.slug !== 'admin');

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
            Manajemen Pengguna
          </Heading>
          <Text fontSize="sm" color="fg.muted" mt="1">
            Kelola akun tim, tetapkan peran akses, dan perbarui status keanggotaan di SQLite.
          </Text>
        </Box>

        {canCreate && (
          <Button
            type="button"
            size="sm"
            bg="action.primary"
            color="action.primaryFg"
            _hover={{ bg: 'action.primaryHover' }}
            borderRadius="lg"
            onClick={openCreateDialog}
            whiteSpace="nowrap"
          >
            <Plus size={16} />
            <span>Tambah Pengguna</span>
          </Button>
        )}
      </Flex>

      {/* Filters Toolbar */}
      <Flex
        direction={{ base: 'column', lg: 'row' }}
        align={{ lg: 'center' }}
        justify="space-between"
        gap="3"
      >
        <Flex direction={{ base: 'column', sm: 'row' }} gap="3" flex="1">
          <Box position="relative" flex="1" maxW="sm">
            <Box
              position="absolute"
              left="3"
              top="50%"
              transform="translateY(-50%)"
              color="fg.subtle"
              pointerEvents="none"
              zIndex={1}
            >
              <Search size={16} aria-hidden="true" />
            </Box>
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Cari pengguna"
              placeholder="Cari nama, email, atau departemen..."
              pl="9"
              pr="3.5"
              bg="bg.surface"
              borderColor="border.input"
              color="fg.default"
              borderRadius="lg"
              _placeholder={{ color: 'fg.subtle' }}
            />
          </Box>

          <Box w={{ base: 'full', sm: '180px' }}>
            <NativeSelect.Root>
              <NativeSelect.Field
                aria-label="Filter berdasarkan peran"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                bg="bg.surface"
                borderColor="border.input"
                color="fg.default"
                borderRadius="lg"
              >
                <option value="all">Semua Peran</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.slug}>
                    {r.name}
                  </option>
                ))}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          </Box>
        </Flex>

        <HStack gap="1" p="1" borderRadius="lg" bg="bg.segment" overflowX="auto" alignSelf="flex-start">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <Button
                key={tab.value}
                type="button"
                size="xs"
                variant="plain"
                px="3"
                py="1.5"
                h="30px"
                borderRadius="md"
                bg={active ? 'bg.surface' : 'transparent'}
                color={active ? 'fg.default' : 'fg.muted'}
                boxShadow={active ? 'xs' : 'none'}
                _hover={{ color: 'fg.default' }}
                onClick={() => setStatusFilter(tab.value)}
                whiteSpace="nowrap"
                flexShrink={0}
              >
                {tab.label}
              </Button>
            );
          })}
        </HStack>
      </Flex>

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
          px="4"
          py="3"
          display="flex"
          alignItems="center"
          justifyContent="space-between"
        >
          <Alert.Description>{notice}</Alert.Description>
          <IconButton
            type="button"
            variant="plain"
            size="xs"
            minW="auto"
            h="auto"
            p="1"
            color="status.active"
            aria-label="Tutup pemberitahuan"
            onClick={() => setNotice(null)}
          >
            <X size={16} />
          </IconButton>
        </Alert.Root>
      )}

      {error && (
        <Alert.Root
          status="error"
          borderRadius="lg"
          bg="status.dangerBg"
          borderWidth="1px"
          borderColor="status.dangerBorder"
          color="status.danger"
          fontSize="sm"
          px="4"
          py="3"
        >
          <Alert.Description>{error}</Alert.Description>
        </Alert.Root>
      )}

      {/* Users Table */}
      <Box
        borderRadius="xl"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.default"
        overflow="hidden"
      >
        <Table.ScrollArea>
          <Table.Root size="sm" minW="780px" variant="line">
            <Table.Header>
              <Table.Row bg="bg.footer" borderColor="border.default">
                <Table.ColumnHeader py="3" px="5" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Pengguna
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Peran
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Departemen
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Status
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Login Terakhir
                </Table.ColumnHeader>
                {(canUpdate || canDelete) && (
                  <Table.ColumnHeader
                    py="3"
                    px="5"
                    fontSize="xs"
                    fontWeight="medium"
                    color="fg.muted"
                    textAlign="end"
                  >
                    Aksi
                  </Table.ColumnHeader>
                )}
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loading && users.length === 0 ? (
                [1, 2, 3, 4].map((idx) => (
                  <Table.Row key={idx} borderColor="border.row">
                    <Table.Cell colSpan={6} py="4" px="5">
                      <Skeleton h="20px" borderRadius="md" />
                    </Table.Cell>
                  </Table.Row>
                ))
              ) : users.length === 0 ? (
                <Table.Row>
                  <Table.Cell colSpan={6} py="12" px="5" textAlign="center">
                    <Text fontSize="sm" fontWeight="medium" color="fg.secondary">
                      Tidak ada pengguna yang cocok dengan filter saat ini.
                    </Text>
                    <Text fontSize="xs" color="fg.muted" mt="1">
                      Coba ubah kata kunci pencarian atau tambahkan pengguna baru.
                    </Text>
                  </Table.Cell>
                </Table.Row>
              ) : (
                users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const canModifyTarget = canUpdate && (u.roleSlug !== 'admin' || canAssignAdmin);
                  const canDeleteTarget =
                    canDelete && !isSelf && (u.roleSlug !== 'admin' || canAssignAdmin);
                  return (
                    <Table.Row
                      key={u.id}
                      borderColor="border.row"
                      _hover={{ bg: 'bg.hover' }}
                      transition="background 0.15s ease"
                    >
                      <Table.Cell py="3.5" px="5">
                        <HStack gap="3" minW="0">
                          <Avatar name={u.name} src={u.avatarUrl} size="sm" />
                          <Box minW="0">
                            <Text fontSize="sm" fontWeight="medium" color="fg.default" truncate>
                              {u.name}
                              {isSelf && (
                                <Text as="span" ml="1.5" fontSize="xs" fontWeight="normal" color="fg.subtle">
                                  (Anda)
                                </Text>
                              )}
                            </Text>
                            <Text fontSize="xs" color="fg.muted" truncate>
                              {u.email}
                            </Text>
                          </Box>
                        </HStack>
                      </Table.Cell>
                      <Table.Cell py="3.5" px="4" color="fg.secondary" whiteSpace="nowrap">
                        <Text fontSize="sm" fontWeight="medium">
                          {u.roleName}
                        </Text>
                      </Table.Cell>
                      <Table.Cell py="3.5" px="4">
                        <Text fontSize="sm" color="fg.default">
                          {u.department}
                        </Text>
                        <Text fontSize="xs" color="fg.muted">
                          {u.jobTitle}
                        </Text>
                      </Table.Cell>
                      <Table.Cell py="3.5" px="4" whiteSpace="nowrap">
                        <Text fontSize="xs" fontWeight="medium" color={STATUS_COLOR_TOKEN[u.status]}>
                          {STATUS_LABELS_ID[u.status]}
                        </Text>
                        {!u.hasPassword && (
                          <Text fontSize="11px" color="fg.subtle">
                            Belum ada sandi
                          </Text>
                        )}
                      </Table.Cell>
                      <Table.Cell
                        py="3.5"
                        px="4"
                        fontSize="xs"
                        color="fg.muted"
                        fontVariantNumeric="tabular-nums"
                        whiteSpace="nowrap"
                      >
                        {formatRelativeTimeId(u.lastLoginAt)}
                      </Table.Cell>
                      {(canUpdate || canDelete) && (
                        <Table.Cell py="3.5" px="5" textAlign="end" whiteSpace="nowrap">
                          <HStack gap="1" justify="flex-end">
                            {canModifyTarget && (
                              <IconButton
                                type="button"
                                variant="ghost"
                                size="xs"
                                aria-label={`Edit ${u.name}`}
                                color="fg.muted"
                                _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                                onClick={() => openEditDialog(u)}
                              >
                                <Pencil size={16} />
                              </IconButton>
                            )}
                            {canDeleteTarget && (
                              <IconButton
                                type="button"
                                variant="ghost"
                                size="xs"
                                aria-label={`Hapus ${u.name}`}
                                color="fg.muted"
                                _hover={{ bg: 'status.dangerBg', color: 'status.danger' }}
                                onClick={() => setDeleteTarget(u)}
                              >
                                <Trash2 size={16} />
                              </IconButton>
                            )}
                          </HStack>
                        </Table.Cell>
                      )}
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>
        <Flex
          px="5"
          py="3"
          borderTopWidth="1px"
          borderColor="border.default"
          fontSize="xs"
          color="fg.muted"
          align="center"
          justify="space-between"
        >
          <Text fontVariantNumeric="tabular-nums">Menampilkan {users.length} pengguna</Text>
          <Text>Data tersimpan secara lokal di SQLite</Text>
        </Flex>
      </Box>

      {/* Add / Edit User Modal */}
      <Dialog.Root
        open={formOpen}
        onOpenChange={(e) => {
          if (!e.open) setFormOpen(false);
        }}
        placement="center"
        scrollBehavior="inside"
      >
        <Portal>
          <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
          <Dialog.Positioner p="4">
            <Dialog.Content
              w="full"
              maxW="lg"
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
                  {editingUser ? `Edit Pengguna — ${editingUser.name}` : 'Tambah Pengguna Baru'}
                </Dialog.Title>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label="Tutup dialog pengguna"
                  color="fg.muted"
                  _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                  onClick={() => setFormOpen(false)}
                >
                  <X size={16} />
                </IconButton>
              </Dialog.Header>

              <Box as="form" onSubmit={handleSaveUser} overflowY="auto">
                <Dialog.Body p="5">
                  <Stack gap="4">
                    {formError && (
                      <Alert.Root
                        status="error"
                        borderRadius="lg"
                        bg="status.dangerBg"
                        borderWidth="1px"
                        borderColor="status.dangerBorder"
                        color="status.danger"
                        fontSize="xs"
                        p="3"
                      >
                        <Alert.Description>{formError}</Alert.Description>
                      </Alert.Root>
                    )}

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                      <Field.Root required>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Nama Lengkap
                        </Field.Label>
                        <Input
                          id="u-name"
                          type="text"
                          size="sm"
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                      <Field.Root required>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Alamat Email
                        </Field.Label>
                        <Input
                          id="u-email"
                          type="email"
                          size="sm"
                          value={formEmail}
                          onChange={(e) => setFormEmail(e.target.value)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                    </SimpleGrid>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                      <Field.Root required>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Peran Akses
                        </Field.Label>
                        <NativeSelect.Root size="sm">
                          <NativeSelect.Field
                            id="u-role"
                            value={formRoleId}
                            onChange={(e) => setFormRoleId(e.target.value)}
                            bg="bg.input"
                            borderColor="border.input"
                            color="fg.default"
                            borderRadius="lg"
                          >
                            {availableRolesForForm.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                      <Field.Root>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Status Akun
                        </Field.Label>
                        <NativeSelect.Root size="sm">
                          <NativeSelect.Field
                            id="u-status"
                            value={formStatus}
                            onChange={(e) => setFormStatus(e.target.value as UserStatus)}
                            bg="bg.input"
                            borderColor="border.input"
                            color="fg.default"
                            borderRadius="lg"
                          >
                            <option value="active">Aktif</option>
                            <option value="suspended">Ditangguhkan</option>
                            <option value="inactive">Nonaktif</option>
                          </NativeSelect.Field>
                          <NativeSelect.Indicator />
                        </NativeSelect.Root>
                      </Field.Root>
                    </SimpleGrid>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                      <Field.Root>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Departemen
                        </Field.Label>
                        <Input
                          id="u-dept"
                          type="text"
                          size="sm"
                          value={formDepartment}
                          onChange={(e) => setFormDepartment(e.target.value)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                      <Field.Root>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Jabatan
                        </Field.Label>
                        <Input
                          id="u-title"
                          type="text"
                          size="sm"
                          value={formJobTitle}
                          onChange={(e) => setFormJobTitle(e.target.value)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                    </SimpleGrid>

                    <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                      <Field.Root>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Nomor Telepon
                        </Field.Label>
                        <Input
                          id="u-phone"
                          type="text"
                          size="sm"
                          value={formPhone}
                          onChange={(e) => setFormPhone(e.target.value)}
                          placeholder="+62 812..."
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                      <Field.Root required={!editingUser}>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          {editingUser ? 'Atur Ulang Kata Sandi (Opsional)' : 'Kata Sandi Awal'}
                        </Field.Label>
                        <Input
                          id="u-password"
                          type="password"
                          size="sm"
                          value={formPassword}
                          onChange={(e) => setFormPassword(e.target.value)}
                          placeholder={editingUser ? 'Kosongkan jika tidak diubah' : 'Minimal 8 karakter'}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                    </SimpleGrid>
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
                    onClick={() => setFormOpen(false)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    loading={saving}
                    loadingText="Menyimpan..."
                    bg="action.primary"
                    color="action.primaryFg"
                    _hover={{ bg: 'action.primaryHover' }}
                    borderRadius="lg"
                  >
                    {editingUser ? 'Simpan Perubahan' : 'Buat Pengguna'}
                  </Button>
                </Dialog.Footer>
              </Box>
            </Dialog.Content>
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* Delete Confirmation Modal */}
      <Dialog.Root
        open={Boolean(deleteTarget)}
        onOpenChange={(e) => {
          if (!e.open) setDeleteTarget(null);
        }}
        placement="center"
        role="alertdialog"
      >
        <Portal>
          <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
          <Dialog.Positioner p="4">
            {deleteTarget && (
              <Dialog.Content
                w="full"
                maxW="md"
                borderRadius="xl"
                bg="bg.surface"
                borderWidth="1px"
                borderColor="border.default"
                boxShadow="xl"
                p="6"
              >
                <Dialog.Title fontSize="md" fontWeight="semibold" color="fg.default">
                  Hapus akun pengguna?
                </Dialog.Title>
                <Dialog.Description fontSize="sm" color="fg.muted" mt="1.5" lineHeight="relaxed">
                  Akun{' '}
                  <Text as="span" fontWeight="medium" color="fg.default">
                    {deleteTarget.name}
                  </Text>{' '}
                  ({deleteTarget.email}) beserta seluruh sesi aktifnya akan dihapus dari basis data SQLite.
                </Dialog.Description>
                <HStack justify="flex-end" gap="2" pt="5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    borderRadius="lg"
                    borderColor="border.input"
                    color="fg.secondary"
                    _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                    onClick={() => setDeleteTarget(null)}
                  >
                    Batal
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    loading={deleting}
                    loadingText="Menghapus..."
                    bg="red.600"
                    color="white"
                    _hover={{ bg: 'red.700' }}
                    borderRadius="lg"
                    onClick={() => void handleDeleteConfirm()}
                  >
                    Hapus Permanen
                  </Button>
                </HStack>
              </Dialog.Content>
            )}
          </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Stack>
  );
}
