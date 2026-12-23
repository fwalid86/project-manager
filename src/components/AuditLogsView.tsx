'use client';

import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Flex,
  Heading,
  HStack,
  Input,
  Skeleton,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';
import { RefreshCw, Search } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { formatDateTimeId } from '../lib/validation';
import type { AuditLogItem, AuditSeverity } from '../types';

const SEVERITY_FILTERS: Array<{ value: 'all' | AuditSeverity; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'info', label: 'Info' },
  { value: 'warning', label: 'Peringatan' },
  { value: 'critical', label: 'Kritis' },
];

const SEVERITY_META: Record<AuditSeverity, { label: string; color: string }> = {
  info: { label: 'Info', color: 'fg.muted' },
  warning: { label: 'Peringatan', color: 'status.warning' },
  critical: { label: 'Kritis', color: 'status.danger' },
};

export function AuditLogsView() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState<'all' | AuditSeverity>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadLogs(nextSearch = search, nextSeverity = severity) {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (nextSearch.trim()) qs.set('search', nextSearch.trim());
      if (nextSeverity !== 'all') qs.set('severity', nextSeverity);
      qs.set('limit', '100');
      const res = await apiRequest<{ logs: AuditLogItem[] }>(`/api/audit-logs?${qs.toString()}`);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat log aktivitas.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs(search, severity);
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, severity]);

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
            Log Aktivitas & Audit
          </Heading>
          <Text fontSize="sm" color="fg.muted" mt="1">
            Rekam jejak autentikasi, perubahan peran, serta pembaruan akun di basis data SQLite.
          </Text>
        </Box>
        <Button
          type="button"
          variant="outline"
          size="xs"
          h="36px"
          px="3.5"
          borderRadius="lg"
          borderColor="border.input"
          bg="bg.surface"
          color="fg.secondary"
          _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
          onClick={() => void loadLogs(search, severity)}
          whiteSpace="nowrap"
        >
          <RefreshCw size={14} />
          <span>Segarkan</span>
        </Button>
      </Flex>

      {/* Filters Toolbar */}
      <Flex
        direction={{ base: 'column', md: 'row' }}
        align={{ md: 'center' }}
        justify="space-between"
        gap="3"
      >
        <Box position="relative" flex="1" maxW="md">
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
            aria-label="Cari aktivitas"
            placeholder="Cari aktor, aksi, atau detail kejadian..."
            pl="9"
            pr="3.5"
            bg="bg.surface"
            borderColor="border.input"
            color="fg.default"
            borderRadius="lg"
            _placeholder={{ color: 'fg.subtle' }}
          />
        </Box>

        <HStack gap="1" p="1" borderRadius="lg" bg="bg.segment" overflowX="auto" alignSelf="flex-start">
          {SEVERITY_FILTERS.map((item) => {
            const active = severity === item.value;
            return (
              <Button
                key={item.value}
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
                onClick={() => setSeverity(item.value)}
                whiteSpace="nowrap"
                flexShrink={0}
              >
                {item.label}
              </Button>
            );
          })}
        </HStack>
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

      <Box
        borderRadius="xl"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.default"
        overflow="hidden"
      >
        <Table.ScrollArea>
          <Table.Root size="sm" minW="720px" variant="line">
            <Table.Header>
              <Table.Row bg="bg.footer" borderColor="border.default">
                <Table.ColumnHeader py="3" px="5" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Waktu
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Pelaku
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Kode Aksi
                </Table.ColumnHeader>
                <Table.ColumnHeader py="3" px="4" fontSize="xs" fontWeight="medium" color="fg.muted">
                  Keterangan
                </Table.ColumnHeader>
                <Table.ColumnHeader
                  py="3"
                  px="5"
                  fontSize="xs"
                  fontWeight="medium"
                  color="fg.muted"
                  textAlign="end"
                >
                  Tingkat
                </Table.ColumnHeader>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {loading && logs.length === 0 ? (
                [1, 2, 3, 4].map((idx) => (
                  <Table.Row key={idx} borderColor="border.row">
                    <Table.Cell colSpan={5} py="4" px="5">
                      <Skeleton h="16px" borderRadius="md" />
                    </Table.Cell>
                  </Table.Row>
                ))
              ) : logs.length === 0 ? (
                <Table.Row>
                  <Table.Cell colSpan={5} py="10" px="5" textAlign="center" fontSize="sm" color="fg.muted">
                    Tidak ada catatan aktivitas yang sesuai dengan filter.
                  </Table.Cell>
                </Table.Row>
              ) : (
                logs.map((log) => {
                  const meta = SEVERITY_META[log.severity] || SEVERITY_META.info;
                  return (
                    <Table.Row
                      key={log.id}
                      borderColor="border.row"
                      _hover={{ bg: 'bg.hover' }}
                      transition="background 0.15s ease"
                    >
                      <Table.Cell
                        py="3"
                        px="5"
                        fontFamily="mono"
                        fontSize="xs"
                        fontVariantNumeric="tabular-nums"
                        color="fg.muted"
                        whiteSpace="nowrap"
                      >
                        {formatDateTimeId(log.createdAt)}
                      </Table.Cell>
                      <Table.Cell py="3" px="4">
                        <Text fontWeight="medium" color="fg.default" lineHeight="tight" fontSize="sm">
                          {log.actorName}
                        </Text>
                        <Text fontSize="xs" color="fg.muted">
                          {log.actorEmail}
                        </Text>
                      </Table.Cell>
                      <Table.Cell
                        py="3"
                        px="4"
                        fontFamily="mono"
                        fontSize="xs"
                        color="fg.secondary"
                        whiteSpace="nowrap"
                      >
                        {log.action}
                      </Table.Cell>
                      <Table.Cell py="3" px="4" fontSize="xs" color="fg.secondary" maxW="md">
                        {log.details}
                      </Table.Cell>
                      <Table.Cell
                        py="3"
                        px="5"
                        textAlign="end"
                        fontSize="xs"
                        fontWeight="medium"
                        color={meta.color}
                        whiteSpace="nowrap"
                      >
                        {meta.label}
                      </Table.Cell>
                    </Table.Row>
                  );
                })
              )}
            </Table.Body>
          </Table.Root>
        </Table.ScrollArea>
      </Box>
    </Stack>
  );
}
