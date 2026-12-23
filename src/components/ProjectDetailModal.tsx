'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  Flex,
  HStack,
  IconButton,
  Portal,
  Progress,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react';
import { Calendar, Pencil, Trash2, Users, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PROJECT_PRIORITY_COLOR,
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_COLOR,
  PROJECT_STATUS_LABELS,
  formatShortDateId,
  isProjectOverdue,
} from '../lib/workspace';
import type { ProjectItem, TeamMemberOption } from '../types';
import { AssigneePicker } from './AssigneePicker';
import { Avatar } from './Avatar';

interface ProjectDetailModalProps {
  project: ProjectItem | null;
  teamMembers: TeamMemberOption[];
  canManage: boolean;
  onClose: () => void;
  onEdit: (project: ProjectItem) => void;
  onDelete: (project: ProjectItem) => void;
  onAssigneesSaved: (project: ProjectItem) => void;
}

export function ProjectDetailModal({
  project,
  teamMembers,
  canManage,
  onClose,
  onEdit,
  onDelete,
  onAssigneesSaved,
}: ProjectDetailModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!project) return;
    setSelectedIds(project.assignees.map((m) => m.id));
    setError(null);
  }, [project]);

  const initialIds = project ? project.assignees.map((m) => m.id).sort().join(',') : '';
  const currentIds = [...selectedIds].sort().join(',');
  const hasChanges = initialIds !== currentIds;
  const overdue = project ? isProjectOverdue(project.dueDate, project.status) : false;

  async function handleSaveAssignees() {
    if (!project) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ project: ProjectItem }>(`/api/projects/${project.id}/assignees`, {
        method: 'PUT',
        body: { assigneeIds: selectedIds },
      });
      onAssigneesSaved(res.project);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui penugasan tim.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open={Boolean(project)}
      onOpenChange={(e) => {
        if (!e.open) onClose();
      }}
      placement="center"
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
        <Dialog.Positioner p="4">
          {project && (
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
                alignItems="flex-start"
                justifyContent="space-between"
                gap="3"
              >
                <Box minW="0">
                  <Text fontSize="xs" fontFamily="mono" color="fg.muted">
                    {project.code}
                    <Text as="span" mx="1.5" aria-hidden="true">
                      ·
                    </Text>
                    <Text as="span" color={PROJECT_STATUS_COLOR[project.status]}>
                      {PROJECT_STATUS_LABELS[project.status]}
                    </Text>
                    <Text as="span" mx="1.5" aria-hidden="true">
                      ·
                    </Text>
                    <Text as="span" color={PROJECT_PRIORITY_COLOR[project.priority]}>
                      Prioritas {PROJECT_PRIORITY_LABELS[project.priority]}
                    </Text>
                  </Text>
                  <Dialog.Title fontSize="lg" fontWeight="semibold" color="fg.default" mt="1">
                    {project.name}
                  </Dialog.Title>
                </Box>
                <IconButton
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label="Tutup detail projek"
                  color="fg.muted"
                  _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                  onClick={onClose}
                  flexShrink={0}
                >
                  <X size={16} />
                </IconButton>
              </Dialog.Header>

              <Dialog.Body p="5">
                <Stack gap="5">
                  {project.description && (
                    <Text fontSize="sm" color="fg.secondary" lineHeight="relaxed">
                      {project.description}
                    </Text>
                  )}

                  {/* Compact progress & date row */}
                  <SimpleGrid
                    columns={{ base: 1, sm: 2 }}
                    gap="4"
                    py="3.5"
                    borderYWidth="1px"
                    borderColor="border.default"
                  >
                    <Stack gap="1.5">
                      <Flex align="center" justify="space-between" fontSize="xs">
                        <Text color="fg.muted">Progres Pengerjaan</Text>
                        <Text
                          fontFamily="mono"
                          fontVariantNumeric="tabular-nums"
                          fontWeight="semibold"
                          color="fg.default"
                        >
                          {project.progress}%
                        </Text>
                      </Flex>
                      <Progress.Root value={project.progress} size="xs">
                        <Progress.Track borderRadius="full" bg="bg.subtle" h="8px">
                          <Progress.Range borderRadius="full" bg="blue.600" />
                        </Progress.Track>
                      </Progress.Root>
                    </Stack>

                    <HStack gap="2" fontSize="xs" color="fg.secondary">
                      <Box color="fg.subtle" flexShrink={0} aria-hidden="true">
                        <Calendar size={16} />
                      </Box>
                      <Box>
                        <Text color="fg.muted">Jadwal</Text>
                        <Text
                          fontFamily="mono"
                          fontVariantNumeric="tabular-nums"
                          fontWeight={overdue ? 'medium' : 'normal'}
                          color={overdue ? 'status.danger' : 'fg.default'}
                        >
                          {formatShortDateId(project.startDate)} – {formatShortDateId(project.dueDate)}
                          {overdue && ' (Terlambat)'}
                        </Text>
                      </Box>
                    </HStack>
                  </SimpleGrid>

                  {error && (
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
                      <Alert.Description>{error}</Alert.Description>
                    </Alert.Root>
                  )}

                  {canManage ? (
                    <AssigneePicker
                      members={teamMembers}
                      selectedIds={selectedIds}
                      onChange={setSelectedIds}
                      label="Penugasan Anggota Tim"
                    />
                  ) : (
                    <Stack gap="3">
                      <HStack gap="1.5" fontSize="xs" fontWeight="medium" color="fg.secondary">
                        <Users size={14} aria-hidden="true" />
                        <Text>Anggota Tim Ditugaskan ({project.assignees.length})</Text>
                      </HStack>
                      {project.assignees.length === 0 ? (
                        <Text fontSize="xs" color="fg.muted">
                          Belum ada anggota tim yang ditugaskan ke projek ini.
                        </Text>
                      ) : (
                        <Box
                          as="ul"
                          listStyleType="none"
                          m="0"
                          p="0"
                          borderWidth="1px"
                          borderColor="border.default"
                          borderRadius="lg"
                          overflow="hidden"
                        >
                          {project.assignees.map((member, idx) => (
                            <Flex
                              as="li"
                              key={member.id}
                              px="3.5"
                              py="2.5"
                              align="center"
                              gap="2.5"
                              borderTopWidth={idx === 0 ? '0' : '1px'}
                              borderColor="border.row"
                            >
                              <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                              <Box minW="0">
                                <Text fontSize="sm" fontWeight="medium" color="fg.default" truncate>
                                  {member.name}
                                </Text>
                                <Text fontSize="xs" color="fg.muted" truncate>
                                  {member.jobTitle} · {member.department}
                                </Text>
                              </Box>
                            </Flex>
                          ))}
                        </Box>
                      )}
                    </Stack>
                  )}
                </Stack>
              </Dialog.Body>

              <Dialog.Footer
                px="5"
                py="3.5"
                borderTopWidth="1px"
                borderColor="border.default"
                bg="bg.footer"
                justifyContent="space-between"
                gap="2"
              >
                {canManage ? (
                  <HStack gap="1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      color="fg.secondary"
                      _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                      onClick={() => onEdit(project)}
                      whiteSpace="nowrap"
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>Edit Detail</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      color="status.danger"
                      _hover={{ bg: 'status.dangerBg' }}
                      onClick={() => onDelete(project)}
                      whiteSpace="nowrap"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>Hapus</span>
                    </Button>
                  </HStack>
                ) : (
                  <Box />
                )}

                <HStack gap="2">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    h="34px"
                    borderRadius="lg"
                    borderColor="border.input"
                    color="fg.secondary"
                    _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                    onClick={onClose}
                    whiteSpace="nowrap"
                  >
                    Tutup
                  </Button>
                  {canManage && (
                    <Button
                      type="button"
                      size="xs"
                      h="34px"
                      px="4"
                      loading={saving}
                      loadingText="Menyimpan..."
                      disabled={!hasChanges}
                      bg="action.primary"
                      color="action.primaryFg"
                      _hover={{ bg: 'action.primaryHover' }}
                      borderRadius="lg"
                      onClick={() => void handleSaveAssignees()}
                      whiteSpace="nowrap"
                    >
                      Simpan Penugasan
                    </Button>
                  )}
                </HStack>
              </Dialog.Footer>
            </Dialog.Content>
          )}
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
