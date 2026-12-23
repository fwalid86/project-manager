'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  Field,
  Flex,
  IconButton,
  Input,
  NativeSelect,
  Portal,
  SimpleGrid,
  Slider,
  Stack,
  Text,
  Textarea,
} from '@chakra-ui/react';
import { X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  PROJECT_PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  generateProjectCode,
  validateProjectInput,
} from '../lib/workspace';
import type {
  ProjectItem,
  ProjectPriority,
  ProjectStatus,
  TeamMemberOption,
} from '../types';
import { AssigneePicker } from './AssigneePicker';

interface ProjectModalProps {
  open: boolean;
  workspaceId: string;
  workspaceName: string;
  existingCodes: string[];
  project: ProjectItem | null;
  teamMembers: TeamMemberOption[];
  onClose: () => void;
  onSaved: (project: ProjectItem, isEdit: boolean) => void;
}

export function ProjectModal({
  open,
  workspaceId,
  workspaceName,
  existingCodes,
  project,
  teamMembers,
  onClose,
  onSaved,
}: ProjectModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('active');
  const [priority, setPriority] = useState<ProjectPriority>('medium');
  const [progress, setProgress] = useState(0);
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (project) {
      setName(project.name);
      setCode(project.code);
      setDescription(project.description);
      setStatus(project.status);
      setPriority(project.priority);
      setProgress(project.progress);
      setStartDate(project.startDate);
      setDueDate(project.dueDate);
      setAssigneeIds(project.assignees.map((m) => m.id));
    } else {
      setName('');
      setCode(generateProjectCode(workspaceName, existingCodes));
      setDescription('');
      setStatus('active');
      setPriority('medium');
      setProgress(0);
      setStartDate(new Date().toISOString().slice(0, 10));
      setDueDate('');
      setAssigneeIds([]);
    }
    setError(null);
  }, [open, project, workspaceName, existingCodes]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const validationErr = validateProjectInput({
      name,
      code,
      description,
      progress,
      startDate,
      dueDate,
    });
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        description: description.trim(),
        status,
        priority,
        progress: status === 'completed' ? 100 : progress,
        startDate,
        dueDate,
        assigneeIds,
      };
      if (project) {
        const res = await apiRequest<{ project: ProjectItem }>(`/api/projects/${project.id}`, {
          method: 'PATCH',
          body: payload,
        });
        onSaved(res.project, true);
      } else {
        const res = await apiRequest<{ project: ProjectItem }>(
          `/api/workspaces/${workspaceId}/projects`,
          {
            method: 'POST',
            body: payload,
          },
        );
        onSaved(res.project, false);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan projek.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => {
        if (!e.open) onClose();
      }}
      placement="center"
      scrollBehavior="inside"
    >
      <Portal>
        <Dialog.Backdrop bg="blackAlpha.600" backdropFilter="blur(2px)" />
        <Dialog.Positioner p="4">
          <Dialog.Content
            w="full"
            maxW="xl"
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
              gap="3"
            >
              <Box minW="0">
                <Dialog.Title fontSize="md" fontWeight="semibold" color="fg.default" truncate>
                  {project ? `Edit Projek — ${project.code}` : 'Tambah Projek Baru'}
                </Dialog.Title>
                <Text fontSize="xs" color="fg.muted" truncate mt="0.5">
                  Workspace: {workspaceName}
                </Text>
              </Box>
              <IconButton
                type="button"
                variant="ghost"
                size="xs"
                aria-label="Tutup dialog projek"
                color="fg.muted"
                _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
                onClick={onClose}
              >
                <X size={16} />
              </IconButton>
            </Dialog.Header>

            <Box as="form" onSubmit={handleSubmit} overflowY="auto">
              <Dialog.Body p="5">
                <Stack gap="4">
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

                  <SimpleGrid columns={{ base: 1, sm: 3 }} gap="4">
                    <Box gridColumn={{ sm: 'span 2' }}>
                      <Field.Root required>
                        <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                          Nama Projek
                        </Field.Label>
                        <Input
                          id="prj-name"
                          type="text"
                          size="sm"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Contoh: Migrasi Sistem Inventaris"
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        />
                      </Field.Root>
                    </Box>

                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Kode Projek
                      </Field.Label>
                      <Input
                        id="prj-code"
                        type="text"
                        size="sm"
                        maxLength={20}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        fontFamily="mono"
                        textTransform="uppercase"
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                      />
                    </Field.Root>
                  </SimpleGrid>

                  <Field.Root>
                    <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                      Deskripsi
                    </Field.Label>
                    <Textarea
                      id="prj-desc"
                      size="sm"
                      rows={2}
                      maxLength={500}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Ringkasan ruang lingkup, sasaran, atau catatan penting projek..."
                      bg="bg.input"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      resize="vertical"
                    />
                  </Field.Root>

                  <SimpleGrid columns={{ base: 1, sm: 3 }} gap="4">
                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Status
                      </Field.Label>
                      <NativeSelect.Root size="sm">
                        <NativeSelect.Field
                          id="prj-status"
                          value={status}
                          onChange={(e) => {
                            const next = e.target.value as ProjectStatus;
                            setStatus(next);
                            if (next === 'completed') setProgress(100);
                          }}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        >
                          {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((key) => (
                            <option key={key} value={key}>
                              {PROJECT_STATUS_LABELS[key]}
                            </option>
                          ))}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                    </Field.Root>

                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Prioritas
                      </Field.Label>
                      <NativeSelect.Root size="sm">
                        <NativeSelect.Field
                          id="prj-priority"
                          value={priority}
                          onChange={(e) => setPriority(e.target.value as ProjectPriority)}
                          bg="bg.input"
                          borderColor="border.input"
                          color="fg.default"
                          borderRadius="lg"
                        >
                          {(Object.keys(PROJECT_PRIORITY_LABELS) as ProjectPriority[]).map((key) => (
                            <option key={key} value={key}>
                              {PROJECT_PRIORITY_LABELS[key]}
                            </option>
                          ))}
                        </NativeSelect.Field>
                        <NativeSelect.Indicator />
                      </NativeSelect.Root>
                    </Field.Root>

                    <Box>
                      <Slider.Root
                        min={0}
                        max={100}
                        step={5}
                        colorPalette="blue"
                        disabled={status === 'completed'}
                        value={[status === 'completed' ? 100 : progress]}
                        onValueChange={(details) => setProgress(details.value[0] ?? 0)}
                      >
                        <Flex align="center" justify="space-between" mb="2.5">
                          <Slider.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                            Progres
                          </Slider.Label>
                          <Text
                            fontSize="xs"
                            fontFamily="mono"
                            fontVariantNumeric="tabular-nums"
                            color="fg.secondary"
                          >
                            {status === 'completed' ? 100 : progress}%
                          </Text>
                        </Flex>
                        <Slider.Control>
                          <Slider.Track bg="bg.subtle">
                            <Slider.Range bg="blue.600" />
                          </Slider.Track>
                          <Slider.Thumb index={0} />
                        </Slider.Control>
                      </Slider.Root>
                    </Box>
                  </SimpleGrid>

                  <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Tanggal Mulai
                      </Field.Label>
                      <Input
                        id="prj-start"
                        type="date"
                        size="sm"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        fontFamily="mono"
                        fontVariantNumeric="tabular-nums"
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                      />
                    </Field.Root>
                    <Field.Root>
                      <Field.Label fontSize="xs" fontWeight="medium" color="fg.secondary">
                        Tenggat Waktu
                      </Field.Label>
                      <Input
                        id="prj-due"
                        type="date"
                        size="sm"
                        value={dueDate}
                        onChange={(e) => setDueDate(e.target.value)}
                        fontFamily="mono"
                        fontVariantNumeric="tabular-nums"
                        bg="bg.input"
                        borderColor="border.input"
                        color="fg.default"
                        borderRadius="lg"
                      />
                    </Field.Root>
                  </SimpleGrid>

                  <Box pt="2" borderTopWidth="1px" borderColor="border.default">
                    <AssigneePicker
                      members={teamMembers}
                      selectedIds={assigneeIds}
                      onChange={setAssigneeIds}
                      label="Anggota Tim Ditugaskan"
                    />
                  </Box>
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
                  onClick={onClose}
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
                  {project ? 'Simpan Perubahan' : 'Buat Projek'}
                </Button>
              </Dialog.Footer>
            </Box>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
