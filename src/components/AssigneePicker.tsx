'use client';

import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Flex,
  HStack,
  IconButton,
  Input,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import { Check, Search, X } from 'lucide-react';
import type { TeamMemberOption } from '../types';
import { Avatar } from './Avatar';

interface AssigneePickerProps {
  members: TeamMemberOption[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  disabled?: boolean;
  label?: string;
}

export function AssigneePicker({
  members,
  selectedIds,
  onChange,
  disabled = false,
  label = 'Tugaskan ke Anggota Tim',
}: AssigneePickerProps) {
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const selectedMembers = useMemo(
    () => members.filter((member) => selectedSet.has(member.id)),
    [members, selectedSet],
  );

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (member) =>
        member.name.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        member.department.toLowerCase().includes(q) ||
        member.jobTitle.toLowerCase().includes(q),
    );
  }, [members, query]);

  function toggleMember(memberId: string) {
    if (disabled) return;
    if (selectedSet.has(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else {
      onChange([...selectedIds, memberId]);
    }
  }

  function handleSelectAllVisible() {
    if (disabled) return;
    const next = new Set(selectedIds);
    for (const m of filteredMembers) {
      if (m.status === 'active') next.add(m.id);
    }
    onChange(Array.from(next));
  }

  function handleClearAll() {
    if (disabled) return;
    onChange([]);
  }

  return (
    <Stack gap="2.5">
      <Flex align="center" justify="space-between" gap="2">
        <Text fontSize="xs" fontWeight="medium" color="fg.secondary">
          {label}
          <Text
            as="span"
            ml="1.5"
            fontFamily="mono"
            color="fg.muted"
            fontVariantNumeric="tabular-nums"
          >
            ({selectedIds.length} dipilih)
          </Text>
        </Text>
        {!disabled && members.length > 0 && (
          <HStack gap="3">
            <Button
              type="button"
              variant="plain"
              size="xs"
              h="auto"
              p="0"
              color="accent.link"
              _hover={{ textDecoration: 'underline' }}
              onClick={handleSelectAllVisible}
              whiteSpace="nowrap"
            >
              Pilih aktif
            </Button>
            {selectedIds.length > 0 && (
              <Button
                type="button"
                variant="plain"
                size="xs"
                h="auto"
                p="0"
                color="fg.muted"
                _hover={{ color: 'fg.default' }}
                onClick={handleClearAll}
                whiteSpace="nowrap"
              >
                Kosongkan
              </Button>
            )}
          </HStack>
        )}
      </Flex>

      {selectedMembers.length > 0 && (
        <Flex
          aria-label="Anggota tim terpilih"
          flexWrap="wrap"
          align="center"
          columnGap="3"
          rowGap="1.5"
          py="2"
          borderYWidth="1px"
          borderColor="border.default"
        >
          {selectedMembers.map((member) => (
            <HStack key={member.id} gap="1.5" fontSize="xs" color="fg.default">
              <Avatar name={member.name} src={member.avatarUrl} boxSize="20px" />
              <Text fontWeight="medium" maxW="140px" truncate>
                {member.name}
              </Text>
              {!disabled && (
                <IconButton
                  type="button"
                  variant="ghost"
                  size="2xs"
                  minW="auto"
                  h="auto"
                  p="0.5"
                  color="fg.subtle"
                  _hover={{ color: 'status.danger', bg: 'transparent' }}
                  onClick={() => toggleMember(member.id)}
                  aria-label={`Lepas penugasan ${member.name}`}
                >
                  <X size={14} />
                </IconButton>
              )}
            </HStack>
          ))}
        </Flex>
      )}

      <Box position="relative">
        <Box
          position="absolute"
          left="2.5"
          top="50%"
          transform="translateY(-50%)"
          color="fg.subtle"
          pointerEvents="none"
          zIndex={1}
        >
          <Search size={14} aria-hidden="true" />
        </Box>
        <Input
          type="search"
          size="xs"
          value={query}
          disabled={disabled}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Cari anggota tim untuk ditugaskan"
          placeholder="Cari nama, email, atau departemen..."
          pl="8"
          pr="3"
          py="1.5"
          h="34px"
          fontSize="xs"
          bg="bg.input"
          borderColor="border.input"
          color="fg.default"
          borderRadius="lg"
          _placeholder={{ color: 'fg.subtle' }}
        />
      </Box>

      <Box
        role="group"
        aria-label="Daftar anggota tim"
        maxH="192px"
        overflowY="auto"
        borderRadius="lg"
        borderWidth="1px"
        borderColor="border.default"
        bg="bg.input"
      >
        {filteredMembers.length === 0 ? (
          <Box px="3.5" py="5" textAlign="center" fontSize="xs" color="fg.muted">
            Tidak ada anggota tim yang cocok dengan pencarian.
          </Box>
        ) : (
          filteredMembers.map((member, idx) => {
            const isSelected = selectedSet.has(member.id);
            const isInactive = member.status !== 'active';
            return (
              <chakra.button
                key={member.id}
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                onClick={() => toggleMember(member.id)}
                display="flex"
                w="full"
                px="3"
                py="2"
                alignItems="center"
                justifyContent="space-between"
                gap="3"
                textAlign="left"
                cursor={disabled ? 'not-allowed' : 'pointer'}
                transition="background 0.15s ease"
                borderTopWidth={idx === 0 ? '0' : '1px'}
                borderColor="border.row"
                bg={isSelected ? 'accent.softBg' : 'transparent'}
                _hover={!disabled && !isSelected ? { bg: 'bg.hover' } : undefined}
              >
                <HStack gap="2.5" minW="0" flex="1">
                  <Avatar name={member.name} src={member.avatarUrl} size="xs" />
                  <Box minW="0">
                    <Text fontSize="xs" fontWeight="medium" color="fg.default" truncate>
                      {member.name}
                      {isInactive && (
                        <Text as="span" ml="1.5" fontWeight="normal" color="status.warning">
                          · {member.status === 'suspended' ? 'Ditangguhkan' : 'Nonaktif'}
                        </Text>
                      )}
                    </Text>
                    <Text fontSize="11px" color="fg.muted" truncate>
                      {member.jobTitle} · {member.department}
                    </Text>
                  </Box>
                </HStack>
                <Flex
                  aria-hidden="true"
                  w="16px"
                  h="16px"
                  borderRadius="sm"
                  flexShrink={0}
                  align="center"
                  justify="center"
                  borderWidth="1px"
                  borderColor={isSelected ? 'blue.600' : 'border.input'}
                  bg={isSelected ? 'blue.600' : 'bg.surface'}
                  color="white"
                >
                  {isSelected && <Check size={12} strokeWidth={2.5} />}
                </Flex>
              </chakra.button>
            );
          })
        )}
      </Box>
    </Stack>
  );
}
