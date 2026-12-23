'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Table,
  Text,
  Textarea,
  chakra,
} from '@chakra-ui/react';
import {
  ArrowLeft,
  ArrowRight,
  FolderKanban,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { hasPermission } from '../lib/rbac';
import { getInitials } from '../lib/validation';
import {
  PROJECT_PRIORITY_COLOR,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_COLOR,
  PROJECT_STATUS_LABELS,
  WORKSPACE_COLOR_OPTIONS,
  WORKSPACE_STATUS_COLOR,
  WORKSPACE_STATUS_LABELS,
  computeWorkspaceMetrics,
  filterProjects,
  formatShortDateId,
  getWorkspaceColorBg,
  isProjectOverdue,
  validateWorkspaceInput,
} from '../lib/workspace';
import type {
  AuthUser,
  ProjectItem,
  ProjectPriority,
  ProjectStatus,
  TeamMemberOption,
  WorkspaceColor,
  WorkspaceItem,
  WorkspaceStatus,
} from '../types';
import { Avatar } from './Avatar';
import { ProjectModal } from './ProjectModal';
import { ProjectDetailModal } from './ProjectDetailModal';

interface WorkspacesViewProps {
  currentUser: AuthUser;
  selectedWorkspaceId: string | null;
  onSelectWorkspace: (workspace: { id: string; name: string } | null) => void;
}

const WS_STATUS_TABS: Array<{ value: 'all' | WorkspaceStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Aktif' },
  { value: 'archived', label: 'Diarsipkan' },
];

const PRJ_STATUS_TABS: Array<{ value: 'all' | ProjectStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'active', label: 'Berjalan' },
  { value: 'planned', label: 'Direncanakan' },
  { value: 'on_hold', label: 'Ditahan' },
  { value: 'completed', label: 'Selesai' },
];

function AvatarStack({ members, max = 4 }: { members: TeamMemberOption[]; max?: number }) {
  if (members.length === 0) {
    return (
      <Text fontSize="xs" color="fg.subtle">
        Belum ditugaskan
      </Text>
    );
  }
  const visible = members.slice(0, max);
  const extra = members.length - visible.length;
  return (
    <HStack gap="2" minW="0">
      <Flex align="center" flexShrink={0}>
        {visible.map((member, idx) => (
          <Box key={member.id} ml={idx === 0 ? '0' : '-8px'}>
            <Avatar name={member.name} src={member.avatarUrl} size="xs" ring />
          </Box>
        ))}
        {extra > 0 && (
          <Flex
            ml="-8px"
            w="28px"
            h="28px"
            borderRadius="full"
            bg="bg.subtle"
            borderWidth="2px"
            borderColor="bg.surface"
            fontSize="10px"
            fontFamily="mono"
            fontVariantNumeric="tabular-nums"
            fontWeight="semibold"
            color="fg.secondary"
            align="center"
            justify="center"
            flexShrink={0}
          >
            +{extra}
          </Flex>
        )}
      </Flex>
      <Text
        fontSize="xs"
        fontFamily="mono"
        fontVariantNumeric="tabular-nums"
        color="fg.muted"
        whiteSpace="nowrap"
      >
        {members.length} orang
      </Text>
    </HStack>
  );
}

export function WorkspacesView({
  currentUser,
  selectedWorkspaceId,
  onSelectWorkspace,
}: WorkspacesViewProps) {
  const canManageWorkspaces = hasPermission(currentUser.permissions, 'workspaces.manage');
  const canManageProjects = hasPermission(currentUser.permissions, 'projects.manage');

  // List state
  const [workspaces, setWorkspaces] = useState<WorkspaceItem[]>([]);
  const [wsSearch, setWsSearch] = useState('');
  const [wsStatusFilter, setWsStatusFilter] = useState<'all' | WorkspaceStatus>('all');
  const [loadingList, setLoadingList] = useState(true);

  // Active workspace detail state
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceItem | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<TeamMemberOption[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Project filters
  const [prjSearch, setPrjSearch] = useState('');
  const [prjStatus, setPrjStatus] = useState<'all' | ProjectStatus>('all');
  const [prjPriority, setPrjPriority] = useState<'all' | ProjectPriority>('all');
  const [prjAssigneeId, setPrjAssigneeId] = useState('all');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Alerts
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Workspace create / edit modal
  const [wsModalOpen, setWsModalOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<WorkspaceItem | null>(null);
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [wsColor, setWsColor] = useState<WorkspaceColor>('blue');
  const [wsStatus, setWsStatus] = useState<WorkspaceStatus>('active');
  const [wsFormError, setWsFormError] = useState<string | null>(null);
  const [savingWs, setSavingWs] = useState(false);

  // Workspace delete confirmation
  const [deleteWsTarget, setDeleteWsTarget] = useState<WorkspaceItem | null>(null);
  const [deletingWs, setDeletingWs] = useState(false);

  // Project create / edit / detail / delete
  const [prjModalOpen, setPrjModalOpen] = useState(false);
  const [editingPrj, setEditingPrj] = useState<ProjectItem | null>(null);
  const [detailPrj, setDetailPrj] = useState<ProjectItem | null>(null);
  const [deletePrjTarget, setDeletePrjTarget] = useState<ProjectItem | null>(null);
  const [deletingPrj, setDeletingPrj] = useState(false);

  const loadWorkspaces = useCallback(
    async (search = wsSearch, status = wsStatusFilter) => {
      setLoadingList(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('search', search.trim());
        if (status !== 'all') qs.set('status', status);
        const res = await apiRequest<{ workspaces: WorkspaceItem[] }>(
          `/api/workspaces?${qs.toString()}`,
        );
        setWorkspaces(res.workspaces);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar workspace.');
      } finally {
        setLoadingList(false);
      }
    },
    [wsSearch, wsStatusFilter],
  );

  const loadTeamMembers = useCallback(async () => {
    try {
      const res = await apiRequest<{ members: TeamMemberOption[] }>('/api/team/options');
      setTeamMembers(res.members);
    } catch {
      // Fallback empty list
    }
  }, []);

  const loadWorkspaceDetail = useCallback(
    async (wsId: string) => {
      setLoadingDetail(true);
      setError(null);
      try {
        const res = await apiRequest<{ workspace: WorkspaceItem; projects: ProjectItem[] }>(
          `/api/workspaces/${wsId}`,
        );
        setActiveWorkspace(res.workspace);
        setProjects(res.projects);
        onSelectWorkspace({ id: res.workspace.id, name: res.workspace.name });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat detail workspace.');
        onSelectWorkspace(null);
      } finally {
        setLoadingDetail(false);
      }
    },
    [onSelectWorkspace],
  );

  useEffect(() => {
    void loadTeamMembers();
  }, [loadTeamMembers]);

  useEffect(() => {
    if (selectedWorkspaceId) {
      void loadWorkspaceDetail(selectedWorkspaceId);
    } else {
      setActiveWorkspace(null);
      setProjects([]);
      const timer = setTimeout(() => {
        void loadWorkspaces(wsSearch, wsStatusFilter);
      }, 150);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWorkspaceId, wsSearch, wsStatusFilter]);

  function openCreateWorkspace() {
    setEditingWs(null);
    setWsName('');
    setWsDesc('');
    setWsColor('blue');
    setWsStatus('active');
    setWsFormError(null);
    setWsModalOpen(true);
  }

  function openEditWorkspace(ws: WorkspaceItem) {
    setEditingWs(ws);
    setWsName(ws.name);
    setWsDesc(ws.description);
    setWsColor(ws.color);
    setWsStatus(ws.status);
    setWsFormError(null);
    setWsModalOpen(true);
  }

  async function handleSaveWorkspace(e: FormEvent) {
    e.preventDefault();
    setWsFormError(null);
    const err = validateWorkspaceInput({ name: wsName, description: wsDesc });
    if (err) {
      setWsFormError(err);
      return;
    }

    setSavingWs(true);
    try {
      if (editingWs) {
        const res = await apiRequest<{ workspace: WorkspaceItem }>(
          `/api/workspaces/${editingWs.id}`,
          {
            method: 'PATCH',
            body: {
              name: wsName.trim(),
              description: wsDesc.trim(),
              color: wsColor,
              status: wsStatus,
            },
          },
        );
        setNotice(`Workspace "${res.workspace.name}" berhasil diperbarui.`);
        if (activeWorkspace && activeWorkspace.id === res.workspace.id) {
          setActiveWorkspace(res.workspace);
          onSelectWorkspace({ id: res.workspace.id, name: res.workspace.name });
        }
      } else {
        const res = await apiRequest<{ workspace: WorkspaceItem }>('/api/workspaces', {
          method: 'POST',
          body: {
            name: wsName.trim(),
            description: wsDesc.trim(),
            color: wsColor,
            status: wsStatus,
          },
        });
        setNotice(`Workspace "${res.workspace.name}" berhasil dibuat.`);
      }
      setWsModalOpen(false);
      await loadWorkspaces();
    } catch (saveErr) {
      setWsFormError(saveErr instanceof Error ? saveErr.message : 'Gagal menyimpan workspace.');
    } finally {
      setSavingWs(false);
    }
  }

  async function handleDeleteWorkspaceConfirm() {
    if (!deleteWsTarget) return;
    setDeletingWs(true);
    setError(null);
    try {
      await apiRequest(`/api/workspaces/${deleteWsTarget.id}`, { method: 'DELETE' });
      const deletedName = deleteWsTarget.name;
      setDeleteWsTarget(null);
      setNotice(`Workspace "${deletedName}" telah dihapus.`);
      if (selectedWorkspaceId === deleteWsTarget.id) {
        onSelectWorkspace(null);
      } else {
        await loadWorkspaces();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus workspace.');
      setDeleteWsTarget(null);
    } finally {
      setDeletingWs(false);
    }
  }

  async function handleDeleteProjectConfirm() {
    if (!deletePrjTarget || !activeWorkspace) return;
    setDeletingPrj(true);
    setError(null);
    try {
      await apiRequest(`/api/projects/${deletePrjTarget.id}`, { method: 'DELETE' });
      const deletedName = deletePrjTarget.name;
      setDeletePrjTarget(null);
      if (detailPrj?.id === deletePrjTarget.id) {
        setDetailPrj(null);
      }
      setNotice(`Projek "${deletedName}" telah dihapus.`);
      await loadWorkspaceDetail(activeWorkspace.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus projek.');
      setDeletePrjTarget(null);
    } finally {
      setDeletingPrj(false);
    }
  }

  const filteredProjects = useMemo(
    () =>
      filterProjects(projects, {
        search: prjSearch,
        status: prjStatus,
        priority: prjPriority,
        assigneeId: prjAssigneeId,
      }),
    [projects, prjSearch, prjStatus, prjPriority, prjAssigneeId],
  );

  const metrics = useMemo(() => computeWorkspaceMetrics(projects), [projects]);
  const existingCodes = useMemo(() => projects.map((p) => p.code), [projects]);

  const workspaceModal = (
    <Dialog.Root
      open={wsModalOpen}
      onOpenChange={(e) => {
        if (!e.open) setWsModalOpen(false);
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
                {editingWs ? `Edit Workspace — ${editingWs.name}` : 'Buat Workspace Baru'}
              </Dialog.Title>
              <IconButton
                type="button"
                variant="ghost"
                size="xs"
                aria-label="Tutup dialog workspace"
                color="fg.muted"
                _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                onClick={() => setWsModalOpen(false)}
              >
                <X size={16} />
              </IconButton>
            </Dialog.Header>

            <Box as="form" onSubmit={handleSaveWorkspace}>
              <Dialog.Body p="5">
                <Stack gap="4">
                  {wsFormError && (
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
                      <Alert.Description>{wsFormError}</Alert.Description>
                    </Alert.Root>
                  )}

                  <Field.Root required>
                    <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                      Nama Workspace
                    </Field.Label>
                    <Input
                      id="ws-name"
                      type="text"
                      size="sm"
                      value={wsName}
                      onChange={(e) => setWsName(e.target.value)}
                      placeholder="Contoh: Divisi Teknik"
                      bg="bg.input"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                    />
                  </Field.Root>

                  <Field.Root>
                    <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                      Deskripsi
                    </Field.Label>
                    <Textarea
                      id="ws-desc"
                      size="sm"
                      rows={3}
                      maxLength={320}
                      value={wsDesc}
                      onChange={(e) => setWsDesc(e.target.value)}
                      placeholder="Jelaskan fokus tim atau ruang lingkup projek di dalam workspace ini..."
                      bg="bg.input"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      resize="vertical"
                    />
                  </Field.Root>

                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                    <Box>
                      <Text fontSize="xs" fontWeight="medium" color="fg.secondary" mb="2">
                        Warna Penanda
                      </Text>
                      <HStack role="radiogroup" aria-label="Pilih warna workspace" gap="2">
                        {WORKSPACE_COLOR_OPTIONS.map((opt) => {
                          const selected = wsColor === opt.value;
                          return (
                            <chakra.button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              aria-label={opt.label}
                              onClick={() => setWsColor(opt.value)}
                              w="28px"
                              h="28px"
                              borderRadius="lg"
                              bg={opt.swatchBg}
                              cursor="pointer"
                              opacity={selected ? 1 : 0.7}
                              transform={selected ? 'scale(1.06)' : 'scale(1)'}
                              outline={selected ? '2px solid' : 'none'}
                              outlineColor="fg.default"
                              outlineOffset="2px"
                              transition="all 0.15s ease"
                              _hover={{ opacity: 1 }}
                            />
                          );
                        })}
                      </HStack>
                    </Box>

                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Status
                      </Field.Label>
                      <NativeSelect.Root size="sm">
                        <NativeSelect.Field
                          id="ws-status"
                          value={wsStatus}
                          onChange={(e) => setWsStatus(e.target.value as WorkspaceStatus)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        >
                          <option value="active">Aktif</option>
                          <option value="archived">Diarsipkan</option>
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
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
                  onClick={() => setWsModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  loading={savingWs}
                  loadingText="Menyimpan..."
                  bg="action.primary"
                  color="action.primaryFg"
                  _hover={{ bg: 'action.primaryHover' }}
                  borderRadius="lg"
                >
                  {editingWs ? 'Simpan Perubahan' : 'Buat Workspace'}
                </Button>
              </Dialog.Footer>
            </Box>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );

  const deleteWsModal = (
    <Dialog.Root
      open={Boolean(deleteWsTarget)}
      onOpenChange={(e) => {
        if (!e.open) setDeleteWsTarget(null);
      }}
      placement="center"
      role="alertdialog"
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
        <Dialog.Positioner p="4">
          {deleteWsTarget && (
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
                Hapus workspace ini?
              </Dialog.Title>
              <Dialog.Description fontSize="sm" color="fg.muted" mt="1.5" lineHeight="relaxed">
                Workspace{' '}
                <Text as="span" fontWeight="medium" color="fg.default">
                  {deleteWsTarget.name}
                </Text>{' '}
                beserta{' '}
                <Text as="span" fontFamily="mono" fontVariantNumeric="tabular-nums" fontWeight="medium">
                  {deleteWsTarget.totalProjects}
                </Text>{' '}
                projek dan seluruh penugasan tim di dalamnya akan dihapus permanen.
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
                  onClick={() => setDeleteWsTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={deletingWs}
                  loadingText="Menghapus..."
                  bg="red.600"
                  color="white"
                  _hover={{ bg: 'red.700' }}
                  borderRadius="lg"
                  onClick={() => void handleDeleteWorkspaceConfirm()}
                >
                  Hapus Permanen
                </Button>
              </HStack>
            </Dialog.Content>
          )}
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );

  const deletePrjModal = (
    <Dialog.Root
      open={Boolean(deletePrjTarget)}
      onOpenChange={(e) => {
        if (!e.open) setDeletePrjTarget(null);
      }}
      placement="center"
      role="alertdialog"
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
        <Dialog.Positioner p="4">
          {deletePrjTarget && (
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
                Hapus projek ini?
              </Dialog.Title>
              <Dialog.Description fontSize="sm" color="fg.muted" mt="1.5" lineHeight="relaxed">
                Projek{' '}
                <Text as="span" fontWeight="medium" color="fg.default">
                  {deletePrjTarget.name}
                </Text>{' '}
                ({deletePrjTarget.code}) beserta penugasan{' '}
                <Text as="span" fontFamily="mono" fontVariantNumeric="tabular-nums">
                  {deletePrjTarget.assignees.length}
                </Text>{' '}
                anggota tim akan dihapus.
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
                  onClick={() => setDeletePrjTarget(null)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  size="sm"
                  loading={deletingPrj}
                  loadingText="Menghapus..."
                  bg="red.600"
                  color="white"
                  _hover={{ bg: 'red.700' }}
                  borderRadius="lg"
                  onClick={() => void handleDeleteProjectConfirm()}
                >
                  Hapus Permanen
                </Button>
              </HStack>
            </Dialog.Content>
          )}
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );

  // ==================== DETAIL VIEW (PROJECTS INSIDE WORKSPACE) ====================
  if (selectedWorkspaceId) {
    if (loadingDetail && !activeWorkspace) {
      return (
        <Stack gap="6" aria-busy="true" aria-label="Memuat workspace">
          <Skeleton h="64px" borderRadius="xl" />
          <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
            {[1, 2, 3, 4].map((idx) => (
              <Skeleton key={idx} h="96px" borderRadius="xl" />
            ))}
          </SimpleGrid>
          <Skeleton h="288px" borderRadius="xl" />
        </Stack>
      );
    }

    if (!activeWorkspace) {
      return (
        <Stack
          p="6"
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          gap="3"
          align="flex-start"
        >
          <Text fontSize="sm" color="fg.secondary">
            {error || 'Workspace tidak ditemukan atau telah dihapus.'}
          </Text>
          <Button
            type="button"
            size="xs"
            bg="action.primary"
            color="action.primaryFg"
            _hover={{ bg: 'action.primaryHover' }}
            borderRadius="lg"
            onClick={() => onSelectWorkspace(null)}
          >
            <ArrowLeft size={14} />
            <span>Kembali ke Daftar Workspace</span>
          </Button>
        </Stack>
      );
    }

    return (
      <Stack gap="6">
        <Stack gap="4">
          <Button
            type="button"
            variant="plain"
            size="xs"
            h="auto"
            p="0"
            alignSelf="flex-start"
            color="fg.muted"
            _hover={{ color: 'fg.default' }}
            onClick={() => {
              setPrjSearch('');
              setPrjStatus('all');
              setPrjPriority('all');
              setPrjAssigneeId('all');
              setNotice(null);
              onSelectWorkspace(null);
            }}
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Semua Workspace</span>
          </Button>

          <Flex
            direction={{ base: 'column', lg: 'row' }}
            align={{ lg: 'flex-end' }}
            justify="space-between"
            gap="4"
          >
            <HStack align="flex-start" gap="3.5" minW="0">
              <Flex
                aria-hidden="true"
                w="44px"
                h="44px"
                borderRadius="xl"
                align="center"
                justify="center"
                fontWeight="bold"
                fontSize="sm"
                flexShrink={0}
                bg={getWorkspaceColorBg(activeWorkspace.color)}
                color="white"
              >
                {getInitials(activeWorkspace.name)}
              </Flex>
              <Box minW="0">
                <Flex flexWrap="wrap" align="center" columnGap="2" rowGap="0.5">
                  <Heading as="h1" fontSize="2xl" fontWeight="semibold" letterSpacing="tight" color="fg.default" truncate>
                    {activeWorkspace.name}
                  </Heading>
                  <Text fontSize="xs" fontWeight="medium" color={WORKSPACE_STATUS_COLOR[activeWorkspace.status]}>
                    · {WORKSPACE_STATUS_LABELS[activeWorkspace.status]}
                  </Text>
                </Flex>
                <Text fontSize="sm" color="fg.muted" mt="1" maxW="2xl">
                  {activeWorkspace.description || 'Kelola daftar projek dan penugasan anggota tim di workspace ini.'}
                </Text>
              </Box>
            </HStack>

            <HStack gap="2" flexShrink={0}>
              {canManageWorkspaces && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  borderRadius="lg"
                  borderColor="border.input"
                  bg="bg.surface"
                  color="fg.secondary"
                  _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                  onClick={() => openEditWorkspace(activeWorkspace)}
                  whiteSpace="nowrap"
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>Edit Workspace</span>
                </Button>
              )}
              {canManageProjects && (
                <Button
                  type="button"
                  size="sm"
                  bg="action.primary"
                  color="action.primaryFg"
                  _hover={{ bg: 'action.primaryHover' }}
                  borderRadius="lg"
                  onClick={() => {
                    setEditingPrj(null);
                    setPrjModalOpen(true);
                  }}
                  whiteSpace="nowrap"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>Tambah Projek</span>
                </Button>
              )}
            </HStack>
          </Flex>
        </Stack>

        {/* Summary KPI Strip */}
        <SimpleGrid as="section" aria-label="Ringkasan projek workspace" columns={{ base: 2, lg: 4 }} gap="4">
          {[
            {
              label: 'Total Projek',
              value: metrics.totalProjects,
              detail: `${metrics.plannedProjects} direncanakan · ${metrics.onHoldProjects} ditahan`,
            },
            {
              label: 'Sedang Berjalan',
              value: metrics.activeProjects,
              detail: metrics.overdueProjects > 0 ? `${metrics.overdueProjects} melewati tenggat` : 'Semua sesuai jadwal',
            },
            {
              label: 'Projek Selesai',
              value: metrics.completedProjects,
              detail: `Rata-rata progres ${metrics.avgProgress}%`,
            },
            {
              label: 'Anggota Terlibat',
              value: metrics.uniqueMemberCount,
              detail: `Dari ${teamMembers.length} anggota tim`,
            },
          ].map((stat) => (
            <Stack
              key={stat.label}
              p={{ base: '4', sm: '5' }}
              borderRadius="xl"
              bg="bg.surface"
              borderWidth="1px"
              borderColor="border.default"
              gap="1.5"
            >
              <Text fontSize="xs" fontWeight="medium" color="fg.muted">
                {stat.label}
              </Text>
              <Text
                fontSize="2xl"
                fontWeight="semibold"
                letterSpacing="tight"
                fontFamily="mono"
                fontVariantNumeric="tabular-nums"
                color="fg.default"
              >
                {stat.value}
              </Text>
              <Text fontSize="xs" color="fg.muted">
                {stat.detail}
              </Text>
            </Stack>
          ))}
        </SimpleGrid>

        {/* Toolbar */}
        <Flex
          direction={{ base: 'column', '2xl': 'row' }}
          align={{ '2xl': 'center' }}
          justify="space-between"
          gap="3"
        >
          <Flex direction={{ base: 'column', sm: 'row' }} gap="2.5" flex="1">
            <Box position="relative" flex="1" maxW={{ sm: 'sm' }}>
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
                value={prjSearch}
                onChange={(e) => setPrjSearch(e.target.value)}
                aria-label="Cari projek"
                placeholder="Cari projek, kode, atau anggota..."
                pl="9"
                pr="3"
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
                  aria-label="Filter prioritas projek"
                  value={prjPriority}
                  onChange={(e) => setPrjPriority(e.target.value as 'all' | ProjectPriority)}
                  bg="bg.surface"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                >
                  <option value="all">Semua Prioritas</option>
                  {(Object.keys(PROJECT_PRIORITY_LABELS) as ProjectPriority[]).map((key) => (
                    <option key={key} value={key}>
                      Prioritas {PROJECT_PRIORITY_LABELS[key]}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Box>

            <Box w={{ base: 'full', sm: '200px' }}>
              <NativeSelect.Root>
                <NativeSelect.Field
                  aria-label="Filter berdasarkan anggota tim"
                  value={prjAssigneeId}
                  onChange={(e) => setPrjAssigneeId(e.target.value)}
                  bg="bg.surface"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                >
                  <option value="all">Semua Anggota Tim</option>
                  {teamMembers.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Box>
          </Flex>

          <Flex align="center" justify={{ base: 'space-between', sm: 'flex-end' }} gap="2">
            <HStack gap="1" p="1" borderRadius="lg" bg="bg.segment" overflowX="auto">
              {PRJ_STATUS_TABS.map((tab) => {
                const active = prjStatus === tab.value;
                return (
                  <Button
                    key={tab.value}
                    type="button"
                    size="xs"
                    variant="plain"
                    px="2.5"
                    py="1.5"
                    h="30px"
                    borderRadius="md"
                    bg={active ? 'bg.surface' : 'transparent'}
                    color={active ? 'fg.default' : 'fg.muted'}
                    boxShadow={active ? 'xs' : 'none'}
                    _hover={{ color: 'fg.default' }}
                    onClick={() => setPrjStatus(tab.value)}
                    whiteSpace="nowrap"
                    flexShrink={0}
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </HStack>

            <HStack gap="1" p="1" borderRadius="lg" bg="bg.segment" flexShrink={0}>
              <IconButton
                type="button"
                size="xs"
                variant="plain"
                h="30px"
                w="30px"
                aria-label="Tampilan tabel"
                aria-pressed={viewMode === 'table'}
                borderRadius="md"
                bg={viewMode === 'table' ? 'bg.surface' : 'transparent'}
                color={viewMode === 'table' ? 'fg.default' : 'fg.muted'}
                boxShadow={viewMode === 'table' ? 'xs' : 'none'}
                onClick={() => setViewMode('table')}
              >
                <List size={16} />
              </IconButton>
              <IconButton
                type="button"
                size="xs"
                variant="plain"
                h="30px"
                w="30px"
                aria-label="Tampilan kartu"
                aria-pressed={viewMode === 'grid'}
                borderRadius="md"
                bg={viewMode === 'grid' ? 'bg.surface' : 'transparent'}
                color={viewMode === 'grid' ? 'fg.default' : 'fg.muted'}
                boxShadow={viewMode === 'grid' ? 'xs' : 'none'}
                onClick={() => setViewMode('grid')}
              >
                <LayoutGrid size={16} />
              </IconButton>
            </HStack>
          </Flex>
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

        {/* Projects List */}
        {filteredProjects.length === 0 ? (
          <Stack
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            p="10"
            align="center"
            textAlign="center"
            gap="3"
          >
            <Text fontSize="sm" fontWeight="medium" color="fg.default">
              {projects.length === 0
                ? 'Belum ada projek di workspace ini.'
                : 'Tidak ada projek yang cocok dengan filter saat ini.'}
            </Text>
            <Text fontSize="xs" color="fg.muted">
              {projects.length === 0
                ? 'Tambahkan projek pertama dan tugaskan satu atau beberapa anggota tim.'
                : 'Coba reset filter status, prioritas, atau anggota tim.'}
            </Text>
            {projects.length === 0 && canManageProjects && (
              <Button
                type="button"
                size="xs"
                mt="1"
                bg="action.primary"
                color="action.primaryFg"
                _hover={{ bg: 'action.primaryHover' }}
                borderRadius="lg"
                onClick={() => {
                  setEditingPrj(null);
                  setPrjModalOpen(true);
                }}
              >
                <Plus size={14} />
                <span>Tambah Projek Pertama</span>
              </Button>
            )}
          </Stack>
        ) : viewMode === 'table' ? (
          <Box
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            overflow="hidden"
          >
            <Table.ScrollArea>
              <Table.Root size="sm" minW="880px" variant="line">
                <Table.Header>
                  <Table.Row bg="bg.footer" borderColor="border.default">
                    <Table.ColumnHeader py="3" px="5" fontSize="xs" fontWeight="medium" color="fg.muted">
                      Projek
                    </Table.ColumnHeader>
                    <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                      Status & Prioritas
                    </Table.ColumnHeader>
                    <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                      Progres
                    </Table.ColumnHeader>
                    <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                      Tim Ditugaskan
                    </Table.ColumnHeader>
                    <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                      Tenggat
                    </Table.ColumnHeader>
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
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {filteredProjects.map((project) => {
                    const overdue = isProjectOverdue(project.dueDate, project.status);
                    return (
                      <Table.Row
                        key={project.id}
                        borderColor="border.row"
                        _hover={{ bg: 'bg.hover' }}
                        transition="background 0.15s ease"
                      >
                        <Table.Cell py="3.5" px="5" maxW="280px">
                          <chakra.button
                            type="button"
                            display="block"
                            textAlign="left"
                            cursor="pointer"
                            w="full"
                            onClick={() => setDetailPrj(project)}
                          >
                            <Text fontSize="11px" fontFamily="mono" color="fg.subtle">
                              {project.code}
                            </Text>
                            <Text
                              fontSize="sm"
                              fontWeight="medium"
                              color="fg.default"
                              _hover={{ color: 'accent.link' }}
                              truncate
                            >
                              {project.name}
                            </Text>
                            {project.description && (
                              <Text fontSize="xs" color="fg.muted" truncate mt="0.5">
                                {project.description}
                              </Text>
                            )}
                          </chakra.button>
                        </Table.Cell>
                        <Table.Cell py="3.5" px="4" whiteSpace="nowrap" fontSize="xs">
                          <Text as="span" fontWeight="medium" color={PROJECT_STATUS_COLOR[project.status]}>
                            {PROJECT_STATUS_LABELS[project.status]}
                          </Text>
                          <Text as="span" mx="1.5" color="border.input" aria-hidden="true">
                            ·
                          </Text>
                          <Text as="span" color={PROJECT_PRIORITY_COLOR[project.priority]}>
                            {PROJECT_PRIORITY_LABELS[project.priority]}
                          </Text>
                        </Table.Cell>
                        <Table.Cell py="3.5" px="4" w="144px">
                          <Stack gap="1">
                            <Text fontSize="xs" fontFamily="mono" fontVariantNumeric="tabular-nums" color="fg.secondary">
                              {project.progress}%
                            </Text>
                            <Progress.Root value={project.progress} size="xs">
                              <Progress.Track borderRadius="full" bg="bg.subtle" h="6px">
                                <Progress.Range borderRadius="full" bg="blue.600" />
                              </Progress.Track>
                            </Progress.Root>
                          </Stack>
                        </Table.Cell>
                        <Table.Cell py="3.5" px="4">
                          <chakra.button
                            type="button"
                            display="inline-flex"
                            alignItems="center"
                            gap="2"
                            cursor="pointer"
                            _hover={{ opacity: 0.85 }}
                            onClick={() => setDetailPrj(project)}
                            aria-label={`Kelola anggota tim projek ${project.name}`}
                          >
                            <AvatarStack members={project.assignees} max={3} />
                          </chakra.button>
                        </Table.Cell>
                        <Table.Cell
                          py="3.5"
                          px="4"
                          fontSize="xs"
                          fontFamily="mono"
                          fontVariantNumeric="tabular-nums"
                          whiteSpace="nowrap"
                        >
                          <Text fontWeight={overdue ? 'medium' : 'normal'} color={overdue ? 'status.danger' : 'fg.muted'}>
                            {formatShortDateId(project.dueDate)}
                          </Text>
                          {overdue && (
                            <Text fontSize="11px" fontFamily="body" color="status.danger">
                              Terlambat
                            </Text>
                          )}
                        </Table.Cell>
                        <Table.Cell py="3.5" px="5" textAlign="end" whiteSpace="nowrap">
                          <HStack gap="1" justify="flex-end">
                            <IconButton
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={`Kelola tim ${project.name}`}
                              color="fg.muted"
                              _hover={{ bg: 'accent.softBg', color: 'accent.link' }}
                              onClick={() => setDetailPrj(project)}
                            >
                              <UserPlus size={16} />
                            </IconButton>
                            {canManageProjects && (
                              <>
                                <IconButton
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  aria-label={`Edit projek ${project.name}`}
                                  color="fg.muted"
                                  _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                                  onClick={() => {
                                    setEditingPrj(project);
                                    setPrjModalOpen(true);
                                  }}
                                >
                                  <Pencil size={16} />
                                </IconButton>
                                <IconButton
                                  type="button"
                                  variant="ghost"
                                  size="xs"
                                  aria-label={`Hapus projek ${project.name}`}
                                  color="fg.muted"
                                  _hover={{ bg: 'status.dangerBg', color: 'status.danger' }}
                                  onClick={() => setDeletePrjTarget(project)}
                                >
                                  <Trash2 size={16} />
                                </IconButton>
                              </>
                            )}
                          </HStack>
                        </Table.Cell>
                      </Table.Row>
                    );
                  })}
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
              <Text fontVariantNumeric="tabular-nums">
                Menampilkan {filteredProjects.length} dari {projects.length} projek
              </Text>
              <Text>Klik projek atau ikon tim untuk mengatur anggota</Text>
            </Flex>
          </Box>
        ) : (
          <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="4">
            {filteredProjects.map((project) => {
              const overdue = isProjectOverdue(project.dueDate, project.status);
              return (
                <Flex
                  as="article"
                  key={project.id}
                  p="5"
                  borderRadius="xl"
                  bg="bg.surface"
                  borderWidth="1px"
                  borderColor="border.default"
                  direction="column"
                  justify="space-between"
                  gap="4"
                >
                  <Stack gap="2.5">
                    <Flex align="flex-start" justify="space-between" gap="2">
                      <Text fontSize="xs" fontFamily="mono" color="fg.muted">
                        {project.code}
                        <Text as="span" mx="1.5" aria-hidden="true">
                          ·
                        </Text>
                        <Text as="span" color={PROJECT_STATUS_COLOR[project.status]}>
                          {PROJECT_STATUS_LABELS[project.status]}
                        </Text>
                      </Text>
                      <Text fontSize="xs" color={PROJECT_PRIORITY_COLOR[project.priority]}>
                        {PROJECT_PRIORITY_LABELS[project.priority]}
                      </Text>
                    </Flex>

                    <chakra.button
                      type="button"
                      display="block"
                      textAlign="left"
                      cursor="pointer"
                      w="full"
                      onClick={() => setDetailPrj(project)}
                    >
                      <Heading
                        as="h3"
                        fontSize="md"
                        fontWeight="semibold"
                        color="fg.default"
                        _hover={{ color: 'accent.link' }}
                      >
                        {project.name}
                      </Heading>
                      <Text fontSize="xs" color="fg.muted" mt="1" lineClamp={2} lineHeight="relaxed">
                        {project.description || 'Belum ada deskripsi projek.'}
                      </Text>
                    </chakra.button>
                  </Stack>

                  <Stack gap="3">
                    <Stack gap="1.5">
                      <Flex align="center" justify="space-between" fontSize="xs">
                        <Text color="fg.muted">
                          Tenggat:{' '}
                          <Text
                            as="span"
                            fontFamily="mono"
                            fontVariantNumeric="tabular-nums"
                            fontWeight={overdue ? 'medium' : 'normal'}
                            color={overdue ? 'status.danger' : 'fg.secondary'}
                          >
                            {formatShortDateId(project.dueDate)}
                          </Text>
                        </Text>
                        <Text fontFamily="mono" fontVariantNumeric="tabular-nums" fontWeight="medium" color="fg.default">
                          {project.progress}%
                        </Text>
                      </Flex>
                      <Progress.Root value={project.progress} size="xs">
                        <Progress.Track borderRadius="full" bg="bg.subtle" h="6px">
                          <Progress.Range borderRadius="full" bg="blue.600" />
                        </Progress.Track>
                      </Progress.Root>
                    </Stack>

                    <Flex pt="3" borderTopWidth="1px" borderColor="border.row" align="center" justify="space-between" gap="2">
                      <chakra.button
                        type="button"
                        cursor="pointer"
                        _hover={{ opacity: 0.85 }}
                        onClick={() => setDetailPrj(project)}
                        aria-label={`Kelola anggota tim projek ${project.name}`}
                      >
                        <AvatarStack members={project.assignees} max={3} />
                      </chakra.button>

                      <HStack gap="1" flexShrink={0}>
                        <IconButton
                          type="button"
                          variant="ghost"
                          size="xs"
                          aria-label={`Kelola tim ${project.name}`}
                          color="fg.muted"
                          _hover={{ bg: 'accent.softBg', color: 'accent.link' }}
                          onClick={() => setDetailPrj(project)}
                        >
                          <UserPlus size={16} />
                        </IconButton>
                        {canManageProjects && (
                          <IconButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            aria-label={`Edit projek ${project.name}`}
                            color="fg.muted"
                            _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                            onClick={() => {
                              setEditingPrj(project);
                              setPrjModalOpen(true);
                            }}
                          >
                            <Pencil size={16} />
                          </IconButton>
                        )}
                      </HStack>
                    </Flex>
                  </Stack>
                </Flex>
              );
            })}
          </SimpleGrid>
        )}

        <ProjectModal
          open={prjModalOpen}
          workspaceId={activeWorkspace.id}
          workspaceName={activeWorkspace.name}
          existingCodes={existingCodes}
          project={editingPrj}
          teamMembers={teamMembers}
          onClose={() => setPrjModalOpen(false)}
          onSaved={(saved, isEdit) => {
            setNotice(
              isEdit
                ? `Projek "${saved.name}" berhasil diperbarui.`
                : `Projek "${saved.name}" berhasil ditambahkan dengan ${saved.assignees.length} anggota tim.`,
            );
            void loadWorkspaceDetail(activeWorkspace.id);
          }}
        />

        <ProjectDetailModal
          project={detailPrj}
          teamMembers={teamMembers}
          canManage={canManageProjects}
          onClose={() => setDetailPrj(null)}
          onEdit={(prj) => {
            setDetailPrj(null);
            setEditingPrj(prj);
            setPrjModalOpen(true);
          }}
          onDelete={(prj) => {
            setDetailPrj(null);
            setDeletePrjTarget(prj);
          }}
          onAssigneesSaved={(updated) => {
            setNotice(
              `Penugasan tim projek "${updated.name}" diperbarui (${updated.assignees.length} anggota).`,
            );
            void loadWorkspaceDetail(activeWorkspace.id);
          }}
        />

        {workspaceModal}
        {deleteWsModal}
        {deletePrjModal}
      </Stack>
    );
  }

  // ==================== LIST VIEW (ALL WORKSPACES) ====================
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
            Manajemen Workspace
          </Heading>
          <Text fontSize="sm" color="fg.muted" mt="1">
            Kelola ruang kerja tim, atur projek di dalamnya, dan tugaskan setiap projek ke banyak anggota.
          </Text>
        </Box>

        {canManageWorkspaces && (
          <Button
            type="button"
            size="sm"
            bg="action.primary"
            color="action.primaryFg"
            _hover={{ bg: 'action.primaryHover' }}
            borderRadius="lg"
            onClick={openCreateWorkspace}
            whiteSpace="nowrap"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Buat Workspace</span>
          </Button>
        )}
      </Flex>

      {/* Filters Toolbar */}
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        align={{ sm: 'center' }}
        justify="space-between"
        gap="3"
      >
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
            value={wsSearch}
            onChange={(e) => setWsSearch(e.target.value)}
            aria-label="Cari workspace"
            placeholder="Cari nama atau deskripsi workspace..."
            pl="9"
            pr="3.5"
            bg="bg.surface"
            borderColor="border.input"
            color="fg.default"
            borderRadius="lg"
            _placeholder={{ color: 'fg.subtle' }}
          />
        </Box>

        <HStack gap="1" p="1" borderRadius="lg" bg="bg.segment" alignSelf="flex-start">
          {WS_STATUS_TABS.map((tab) => {
            const active = wsStatusFilter === tab.value;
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
                onClick={() => setWsStatusFilter(tab.value)}
                whiteSpace="nowrap"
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

      {loadingList && workspaces.length === 0 ? (
        <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="4" aria-busy="true">
          {[1, 2, 3].map((idx) => (
            <Skeleton key={idx} h="208px" borderRadius="xl" />
          ))}
        </SimpleGrid>
      ) : workspaces.length === 0 ? (
        <Stack
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          p="12"
          align="center"
          textAlign="center"
          gap="3"
        >
          <Box color="fg.subtle" aria-hidden="true">
            <FolderKanban size={32} />
          </Box>
          <Text fontSize="sm" fontWeight="medium" color="fg.default">
            {wsSearch || wsStatusFilter !== 'all'
              ? 'Tidak ada workspace yang cocok dengan filter.'
              : 'Belum ada workspace yang dibuat.'}
          </Text>
          <Text fontSize="xs" color="fg.muted">
            Buat workspace untuk mulai mengelompokkan projek dan menugaskan anggota tim.
          </Text>
          {canManageWorkspaces && (
            <Button
              type="button"
              size="xs"
              mt="1"
              bg="action.primary"
              color="action.primaryFg"
              _hover={{ bg: 'action.primaryHover' }}
              borderRadius="lg"
              onClick={openCreateWorkspace}
            >
              <Plus size={14} />
              <span>Buat Workspace Pertama</span>
            </Button>
          )}
        </Stack>
      ) : (
        <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} gap="4">
          {workspaces.map((ws) => (
            <Flex
              as="article"
              key={ws.id}
              p="5"
              borderRadius="xl"
              bg="bg.surface"
              borderWidth="1px"
              borderColor="border.default"
              direction="column"
              justify="space-between"
              gap="5"
            >
              <Stack gap="3">
                <Flex align="flex-start" justify="space-between" gap="3">
                  <HStack gap="3" minW="0">
                    <Flex
                      aria-hidden="true"
                      w="40px"
                      h="40px"
                      borderRadius="lg"
                      align="center"
                      justify="center"
                      fontWeight="bold"
                      fontSize="xs"
                      flexShrink={0}
                      bg={getWorkspaceColorBg(ws.color)}
                      color="white"
                    >
                      {getInitials(ws.name)}
                    </Flex>
                    <Box minW="0">
                      <chakra.button
                        type="button"
                        textAlign="left"
                        fontSize="md"
                        fontWeight="semibold"
                        color="fg.default"
                        _hover={{ color: 'accent.link' }}
                        truncate
                        display="block"
                        cursor="pointer"
                        onClick={() => {
                          setNotice(null);
                          onSelectWorkspace({ id: ws.id, name: ws.name });
                        }}
                      >
                        {ws.name}
                      </chakra.button>
                      <Text fontSize="xs" color="fg.muted" fontFamily="mono" fontVariantNumeric="tabular-nums">
                        <Text as="span" color={WORKSPACE_STATUS_COLOR[ws.status]}>
                          {WORKSPACE_STATUS_LABELS[ws.status]}
                        </Text>
                        <Text as="span" mx="1.5" color="border.input" aria-hidden="true">
                          ·
                        </Text>
                        <span>{ws.totalProjects} projek</span>
                      </Text>
                    </Box>
                  </HStack>

                  {canManageWorkspaces && (
                    <HStack gap="0.5" flexShrink={0}>
                      <IconButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-label={`Edit workspace ${ws.name}`}
                        color="fg.subtle"
                        _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                        onClick={() => openEditWorkspace(ws)}
                      >
                        <Pencil size={14} />
                      </IconButton>
                      <IconButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-label={`Hapus workspace ${ws.name}`}
                        color="fg.subtle"
                        _hover={{ bg: 'status.dangerBg', color: 'status.danger' }}
                        onClick={() => setDeleteWsTarget(ws)}
                      >
                        <Trash2 size={14} />
                      </IconButton>
                    </HStack>
                  )}
                </Flex>

                <Text fontSize="xs" color="fg.muted" lineHeight="relaxed" lineClamp={2} minH="40px">
                  {ws.description || 'Belum ada deskripsi untuk workspace ini.'}
                </Text>

                <Stack gap="1.5">
                  <Flex align="center" justify="space-between" fontSize="xs" color="fg.muted">
                    <Text fontFamily="mono" fontVariantNumeric="tabular-nums">
                      {ws.activeProjects} aktif · {ws.completedProjects} selesai
                    </Text>
                    <Text fontFamily="mono" fontVariantNumeric="tabular-nums" fontWeight="medium" color="fg.default">
                      {ws.avgProgress}%
                    </Text>
                  </Flex>
                  <Progress.Root
                    value={ws.totalProjects > 0 ? Math.max(ws.avgProgress, 2) : 0}
                    size="xs"
                  >
                    <Progress.Track borderRadius="full" bg="bg.subtle" h="6px">
                      <Progress.Range borderRadius="full" bg="action.primary" />
                    </Progress.Track>
                  </Progress.Root>
                </Stack>
              </Stack>

              <Flex pt="3.5" borderTopWidth="1px" borderColor="border.row" align="center" justify="space-between" gap="2">
                <AvatarStack members={ws.membersPreview} max={4} />
                <Button
                  type="button"
                  variant="plain"
                  size="xs"
                  h="auto"
                  p="0"
                  color="accent.link"
                  fontWeight="medium"
                  _hover={{ textDecoration: 'underline' }}
                  onClick={() => {
                    setNotice(null);
                    onSelectWorkspace({ id: ws.id, name: ws.name });
                  }}
                  whiteSpace="nowrap"
                  flexShrink={0}
                >
                  <span>Kelola Projek</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </Button>
              </Flex>
            </Flex>
          ))}
        </SimpleGrid>
      )}

      {workspaceModal}
      {deleteWsModal}
    </Stack>
  );
}
