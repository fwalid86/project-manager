'use client';

import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Flex,
  Grid,
  GridItem,
  Heading,
  HStack,
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from '@chakra-ui/react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { STATUS_COLOR_TOKEN, STATUS_LABELS_ID, hasPermission } from '../lib/rbac';
import { formatRelativeTimeId } from '../lib/validation';
import type { AppSection, AuthUser, DashboardSummary, ThemeMode } from '../types';
import { Avatar } from './Avatar';

interface DashboardViewProps {
  user: AuthUser;
  theme: ThemeMode;
  onNavigate: (section: AppSection) => void;
}

const SEVERITY_LABEL: Record<string, string> = {
  info: 'Info',
  warning: 'Peringatan',
  critical: 'Kritis',
};

const SEVERITY_COLOR: Record<string, string> = {
  info: 'fg.muted',
  warning: 'status.warning',
  critical: 'status.danger',
};

export function DashboardView({ user, theme, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadSummary() {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<DashboardSummary>('/api/dashboard/summary');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSummary();
  }, []);

  const canManageUsers = hasPermission(user.permissions, 'users.read');
  const canReadRoles = hasPermission(user.permissions, 'roles.read');
  const canReadAudit = hasPermission(user.permissions, 'audit.read');

  if (loading && !data) {
    return (
      <Stack gap="6" aria-busy="true" aria-label="Memuat ringkasan dashboard">
        <SimpleGrid columns={{ base: 1, sm: 2, xl: 4 }} gap="4">
          {[1, 2, 3, 4].map((idx) => (
            <Skeleton key={idx} h="112px" borderRadius="xl" />
          ))}
        </SimpleGrid>
        <Grid templateColumns={{ base: '1fr', xl: 'repeat(3, 1fr)' }} gap="4">
          <GridItem colSpan={{ xl: 2 }}>
            <Skeleton h="320px" borderRadius="xl" />
          </GridItem>
          <GridItem>
            <Skeleton h="320px" borderRadius="xl" />
          </GridItem>
        </Grid>
      </Stack>
    );
  }

  if (error) {
    return (
      <Stack
        p="6"
        borderRadius="xl"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="status.dangerBorder"
        gap="3"
        align="flex-start"
      >
        <Text fontSize="sm" fontWeight="medium" color="status.danger">
          {error}
        </Text>
        <Button
          type="button"
          size="xs"
          bg="action.primary"
          color="action.primaryFg"
          _hover={{ bg: 'action.primaryHover' }}
          borderRadius="lg"
          onClick={() => void loadSummary()}
        >
          Coba Lagi
        </Button>
      </Stack>
    );
  }

  if (!data) return null;

  const isDark = theme === 'dark';
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const chartMax = Math.max(
    2,
    ...data.activitySeries.map((pt) => Math.max(pt.logins, pt.changes)),
  );

  const canReadWorkspaces = hasPermission(user.permissions, 'workspaces.read');

  const kpis = [
    {
      label: 'Workspace Aktif',
      value: data.stats.totalWorkspaces,
      detail: `${data.stats.totalProjects} total projek`,
      action: canReadWorkspaces ? () => onNavigate('workspaces') : undefined,
    },
    {
      label: 'Projek Berjalan',
      value: data.stats.activeProjects,
      detail: `${data.stats.completedProjects} projek selesai`,
      action: canReadWorkspaces ? () => onNavigate('workspaces') : undefined,
    },
    {
      label: 'Pengguna Aktif',
      value: data.stats.activeUsers,
      detail: `Dari ${data.stats.totalUsers} akun · ${data.stats.newUsersThisMonth} baru bulan ini`,
      action: canManageUsers ? () => onNavigate('users') : undefined,
    },
    {
      label: 'Sesi Aktif',
      value: data.stats.activeSessions,
      detail: `${data.stats.eventsLast7Days} aktivitas 7 hari terakhir`,
      action: canReadAudit ? () => onNavigate('audit') : undefined,
    },
  ];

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
            Selamat datang, {user.name.split(' ')[0]}
          </Heading>
          <Text fontSize="sm" color="fg.muted" mt="1">
            Ringkasan workspace, projek aktif, pengguna, dan aktivitas terbaru yang tersimpan di SQLite.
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
          onClick={() => void loadSummary()}
          whiteSpace="nowrap"
        >
          <RefreshCw size={14} />
          <span>Muat Ulang</span>
        </Button>
      </Flex>

      {/* KPI Strip */}
      <SimpleGrid
        as="section"
        aria-label="Metrik utama"
        columns={{ base: 1, sm: 2, xl: 4 }}
        gap="4"
      >
        {kpis.map((item) => (
          <Flex
            key={item.label}
            p="5"
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            direction="column"
            justify="space-between"
            gap="3"
          >
            <Flex align="center" justify="space-between" gap="2">
              <Text fontSize="xs" fontWeight="medium" color="fg.muted">
                {item.label}
              </Text>
              {item.action && (
                <Button
                  type="button"
                  variant="plain"
                  size="xs"
                  h="auto"
                  p="0"
                  color="accent.link"
                  fontWeight="medium"
                  _hover={{ textDecoration: 'underline' }}
                  onClick={item.action}
                  whiteSpace="nowrap"
                >
                  Lihat
                </Button>
              )}
            </Flex>
            <Text
              fontSize="3xl"
              fontWeight="semibold"
              letterSpacing="tight"
              fontFamily="mono"
              fontVariantNumeric="tabular-nums"
              lineHeight="1.1"
              color="fg.default"
            >
              {item.value}
            </Text>
            <Text fontSize="xs" color="fg.muted">
              {item.detail}
            </Text>
          </Flex>
        ))}
      </SimpleGrid>

      {/* Main Chart + Role Distribution */}
      <Grid
        as="section"
        templateColumns={{ base: '1fr', xl: 'repeat(3, 1fr)' }}
        gap="4"
        alignItems="stretch"
      >
        <GridItem colSpan={{ xl: 2 }}>
          <Flex
            direction="column"
            h="full"
            p={{ base: '5', sm: '6' }}
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
          >
            <Flex flexWrap="wrap" align="center" justify="space-between" gap="2" mb="6">
              <Box>
                <Heading as="h2" fontSize="md" fontWeight="semibold" color="fg.default">
                  Tren Aktivitas 7 Hari
                </Heading>
                <Text fontSize="xs" color="fg.muted" mt="0.5">
                  Perbandingan sesi masuk pengguna dan perubahan konfigurasi sistem.
                </Text>
              </Box>
              <HStack gap="4" fontSize="xs" color="fg.muted">
                <HStack gap="1.5">
                  <Box w="10px" h="10px" borderRadius="xs" bg="#2563EB" aria-hidden="true" />
                  <Text>Masuk</Text>
                </HStack>
                <HStack gap="1.5">
                  <Box
                    w="10px"
                    h="10px"
                    borderRadius="xs"
                    bg={isDark ? '#64748B' : '#94A3B8'}
                    aria-hidden="true"
                  />
                  <Text>Perubahan</Text>
                </HStack>
              </HStack>
            </Flex>

            <Box h="256px" w="full" minW="0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activitySeries} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="karsaLoginFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563EB" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="karsaChangeFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#64748B" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#64748B" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, chartMax]}
                    allowDecimals={false}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                      borderColor: isDark ? '#334155' : '#E2E8F0',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDark ? '#F1F5F9' : '#0F172A',
                    }}
                  />
                  <Area
                    type="monotoneX"
                    dataKey="logins"
                    name="Sesi Masuk"
                    stroke="#2563EB"
                    strokeWidth={2}
                    fill="url(#karsaLoginFill)"
                  />
                  <Area
                    type="monotoneX"
                    dataKey="changes"
                    name="Perubahan Data"
                    stroke={isDark ? '#94A3B8' : '#475569'}
                    strokeWidth={1.75}
                    fill="url(#karsaChangeFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </Box>
          </Flex>
        </GridItem>

        <GridItem>
          <Flex
            direction="column"
            justify="space-between"
            h="full"
            p={{ base: '5', sm: '6' }}
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            gap="5"
          >
            <Box>
              <Flex align="center" justify="space-between" gap="2" mb="5">
                <Box>
                  <Heading as="h2" fontSize="md" fontWeight="semibold" color="fg.default">
                    Distribusi Peran
                  </Heading>
                  <Text fontSize="xs" color="fg.muted" mt="0.5">
                    Proporsi akun berdasarkan hak akses.
                  </Text>
                </Box>
                {canReadRoles && (
                  <Button
                    type="button"
                    variant="plain"
                    size="xs"
                    h="auto"
                    p="0"
                    color="accent.link"
                    fontWeight="medium"
                    _hover={{ textDecoration: 'underline' }}
                    onClick={() => onNavigate('roles')}
                    whiteSpace="nowrap"
                  >
                    Atur Peran
                  </Button>
                )}
              </Flex>

              <Stack gap="4">
                {data.roleDistribution.map((role) => (
                  <Stack key={role.roleSlug} gap="1.5">
                    <Flex align="baseline" justify="space-between" gap="2" fontSize="sm">
                      <Text fontWeight="medium" color="fg.default" truncate>
                        {role.roleName}
                      </Text>
                      <Text
                        fontSize="xs"
                        fontFamily="mono"
                        fontVariantNumeric="tabular-nums"
                        color="fg.muted"
                        flexShrink={0}
                      >
                        {role.count} akun · {role.percentage}%
                      </Text>
                    </Flex>
                    <Progress.Root
                      value={Math.max(role.count > 0 ? 4 : 0, role.percentage)}
                      size="xs"
                    >
                      <Progress.Track borderRadius="full" bg="bg.subtle" h="8px">
                        <Progress.Range borderRadius="full" bg="action.primary" />
                      </Progress.Track>
                    </Progress.Root>
                  </Stack>
                ))}
              </Stack>
            </Box>

            <Flex
              pt="4"
              borderTopWidth="1px"
              borderColor="border.default"
              fontSize="xs"
              color="fg.muted"
              align="center"
              justify="space-between"
            >
              <Text>Peran Anda saat ini</Text>
              <Text fontWeight="semibold" color="fg.default">
                {user.roleName}
              </Text>
            </Flex>
          </Flex>
        </GridItem>
      </Grid>

      {/* Bottom Split: Recent Members & Audit Logs */}
      <SimpleGrid as="section" columns={{ base: 1, xl: 2 }} gap="4">
        <Box
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          overflow="hidden"
        >
          <Flex
            px="5"
            py="4"
            borderBottomWidth="1px"
            borderColor="border.default"
            align="center"
            justify="space-between"
            gap="3"
          >
            <Box>
              <Heading as="h2" fontSize="md" fontWeight="semibold" color="fg.default">
                Anggota Terbaru
              </Heading>
              <Text fontSize="xs" color="fg.muted" mt="0.5">
                Akun yang baru ditambahkan ke sistem.
              </Text>
            </Box>
            {canManageUsers && (
              <Button
                type="button"
                variant="plain"
                size="xs"
                h="auto"
                p="0"
                color="accent.link"
                fontWeight="medium"
                _hover={{ textDecoration: 'underline' }}
                onClick={() => onNavigate('users')}
                whiteSpace="nowrap"
              >
                <span>Semua</span>
                <ArrowRight size={14} />
              </Button>
            )}
          </Flex>

          {!canManageUsers ? (
            <Box p="6" fontSize="sm" color="fg.muted">
              Peran Anda tidak memiliki izin untuk melihat direktori pengguna.
            </Box>
          ) : data.recentUsers.length === 0 ? (
            <Box p="6" fontSize="sm" color="fg.muted">
              Belum ada anggota tambahan di ruang kerja ini.
            </Box>
          ) : (
            <Box as="ul" listStyleType="none" m="0" p="0">
              {data.recentUsers.map((member, idx) => (
                <Flex
                  as="li"
                  key={member.id}
                  px="5"
                  py="3.5"
                  align="center"
                  justify="space-between"
                  gap="3"
                  borderTopWidth={idx === 0 ? '0' : '1px'}
                  borderColor="border.row"
                  _hover={{ bg: 'bg.hover' }}
                  transition="background 0.15s ease"
                >
                  <HStack gap="3" minW="0">
                    <Avatar name={member.name} src={member.avatarUrl} size="sm" />
                    <Box minW="0">
                      <Text fontSize="sm" fontWeight="medium" color="fg.default" truncate>
                        {member.name}
                      </Text>
                      <Text fontSize="xs" color="fg.muted" truncate>
                        {member.roleName} · {member.department}
                      </Text>
                    </Box>
                  </HStack>
                  <Box textAlign="right" flexShrink={0}>
                    <Text fontSize="xs" fontWeight="medium" color={STATUS_COLOR_TOKEN[member.status]}>
                      {STATUS_LABELS_ID[member.status]}
                    </Text>
                    <Text fontSize="xs" color="fg.subtle" fontVariantNumeric="tabular-nums">
                      {formatRelativeTimeId(member.createdAt)}
                    </Text>
                  </Box>
                </Flex>
              ))}
            </Box>
          )}
        </Box>

        <Box
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          overflow="hidden"
        >
          <Flex
            px="5"
            py="4"
            borderBottomWidth="1px"
            borderColor="border.default"
            align="center"
            justify="space-between"
            gap="3"
          >
            <Box>
              <Heading as="h2" fontSize="md" fontWeight="semibold" color="fg.default">
                Aktivitas Terbaru
              </Heading>
              <Text fontSize="xs" color="fg.muted" mt="0.5">
                Catatan autentikasi dan perubahan hak akses.
              </Text>
            </Box>
            {canReadAudit && (
              <Button
                type="button"
                variant="plain"
                size="xs"
                h="auto"
                p="0"
                color="accent.link"
                fontWeight="medium"
                _hover={{ textDecoration: 'underline' }}
                onClick={() => onNavigate('audit')}
                whiteSpace="nowrap"
              >
                <span>Semua</span>
                <ArrowRight size={14} />
              </Button>
            )}
          </Flex>

          {!canReadAudit ? (
            <Box p="6" fontSize="sm" color="fg.muted">
              Peran Anda tidak memiliki izin untuk membaca log aktivitas.
            </Box>
          ) : data.recentLogs.length === 0 ? (
            <Box p="6" fontSize="sm" color="fg.muted">
              Belum ada aktivitas tercatat.
            </Box>
          ) : (
            <Box as="ul" listStyleType="none" m="0" p="0">
              {data.recentLogs.map((log, idx) => (
                <Stack
                  as="li"
                  key={log.id}
                  px="5"
                  py="3.5"
                  gap="1"
                  borderTopWidth={idx === 0 ? '0' : '1px'}
                  borderColor="border.row"
                  _hover={{ bg: 'bg.hover' }}
                  transition="background 0.15s ease"
                >
                  <Flex align="center" justify="space-between" gap="2" fontSize="xs">
                    <Text fontWeight="medium" color="fg.default" truncate>
                      {log.actorName}
                    </Text>
                    <Text
                      fontFamily="mono"
                      fontVariantNumeric="tabular-nums"
                      color="fg.subtle"
                      flexShrink={0}
                    >
                      {formatRelativeTimeId(log.createdAt)}
                    </Text>
                  </Flex>
                  <Text fontSize="xs" color="fg.secondary" lineHeight="relaxed">
                    {log.details}
                  </Text>
                  <Text fontSize="11px" color="fg.subtle">
                    <Text as="span" fontFamily="mono">
                      {log.action}
                    </Text>
                    <Text as="span" mx="1.5" aria-hidden="true">
                      ·
                    </Text>
                    <Text
                      as="span"
                      fontWeight="medium"
                      color={SEVERITY_COLOR[log.severity] || SEVERITY_COLOR.info}
                    >
                      {SEVERITY_LABEL[log.severity] || 'Info'}
                    </Text>
                  </Text>
                </Stack>
              ))}
            </Box>
          )}
        </Box>
      </SimpleGrid>
    </Stack>
  );
}
