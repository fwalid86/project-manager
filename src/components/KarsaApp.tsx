'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Drawer,
  Flex,
  HStack,
  IconButton,
  Portal,
  Separator,
  Spinner,
  Stack,
  Text,
  chakra,
} from '@chakra-ui/react';
import {
  Activity,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Shield,
  Sun,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { apiRequest, setMemoryToken } from '../lib/api';
import { hasPermission } from '../lib/rbac';
import type { AppSection, AuthUser, ThemeMode } from '../types';
import { AuthView } from './AuthView';
import { Avatar } from './Avatar';
import { DashboardView } from './DashboardView';
import { WorkspacesView } from './WorkspacesView';
import { UsersView } from './UsersView';
import { RolesView } from './RolesView';
import { AuditLogsView } from './AuditLogsView';
import { ProfileView } from './ProfileView';

const SECTION_LABELS: Record<AppSection, string> = {
  dashboard: 'Ringkasan',
  workspaces: 'Workspace',
  users: 'Pengguna',
  roles: 'Peran & Izin',
  audit: 'Aktivitas',
  profile: 'Akun & Profil',
};

export function KarsaApp() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [section, setSection] = useState<AppSection>('dashboard');
  const [selectedWorkspace, setSelectedWorkspace] = useState<{ id: string; name: string } | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('light');

  const applyThemeClass = useCallback((next: ThemeMode) => {
    setTheme(next);
    if (next === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    } else {
      document.documentElement.classList.remove('dark');
      document.documentElement.style.colorScheme = 'light';
    }
  }, []);

  const refreshAuthStatus = useCallback(async () => {
    setBootError(null);
    try {
      const res = await apiRequest<{
        initialized: boolean;
        authenticated: boolean;
        user: AuthUser | null;
      }>('/api/auth/status', { timeoutMs: 12_000 });
      setInitialized(res.initialized);
      setUser(res.user);
      if (res.user) {
        applyThemeClass(res.user.theme);
      }
    } catch (err) {
      setUser(null);
      setBootError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke server. Periksa koneksi lalu coba lagi.',
      );
    } finally {
      setBooting(false);
    }
  }, [applyThemeClass]);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  async function handleToggleTheme() {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    applyThemeClass(next);
    if (user && hasPermission(user.permissions, 'profile.edit')) {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/profile/preferences', {
          method: 'PATCH',
          body: {
            theme: next,
            timezone: user.timezone || 'Asia/Jakarta',
            notifyEmail: user.notifyEmail,
            notifySecurity: user.notifySecurity,
          },
        });
        setUser(res.user);
      } catch {
        // Keep local theme active even if network fails
      }
    }
  }

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local state regardless
    }
    setMemoryToken(null);
    setUser(null);
    setSection('dashboard');
    setSelectedWorkspace(null);
    setMobileMenuOpen(false);
  }

  function handleNavigate(next: AppSection) {
    setSection(next);
    if (next !== 'workspaces') {
      setSelectedWorkspace(null);
    }
    setMobileMenuOpen(false);
  }

  if (booting) {
    return (
      <Flex
        minH="100vh"
        align="center"
        justify="center"
        bg="bg.canvas"
        color="fg.secondary"
        gap="3"
      >
        <Spinner size="sm" color="accent.link" />
        <Text fontSize="sm" fontWeight="medium">
          Menyiapkan ruang kerja...
        </Text>
      </Flex>
    );
  }

  if (bootError && !user) {
    return (
      <Flex
        minH="100vh"
        direction="column"
        align="center"
        justify="center"
        bg="bg.canvas"
        color="fg.default"
        px="6"
        gap="4"
        textAlign="center"
      >
        <Text fontSize="md" fontWeight="semibold">
          Tidak dapat memuat ruang kerja
        </Text>
        <Text fontSize="sm" color="fg.muted" maxW="md">
          {bootError}
        </Text>
        <Button
          type="button"
          size="sm"
          bg="action.primary"
          color="action.primaryFg"
          _hover={{ bg: 'action.primaryHover' }}
          borderRadius="lg"
          onClick={() => {
            setBooting(true);
            void refreshAuthStatus();
          }}
        >
          Coba Lagi
        </Button>
      </Flex>
    );
  }

  if (!user) {
    return (
      <AuthView
        initialized={initialized}
        theme={theme}
        onToggleTheme={() => void handleToggleTheme()}
        onAuthenticated={(authedUser) => {
          setInitialized(true);
          setUser(authedUser);
          applyThemeClass(authedUser.theme);
          setSection('dashboard');
        }}
      />
    );
  }

  const navItems: Array<{
    id: AppSection;
    label: string;
    icon: typeof LayoutDashboard;
    visible: boolean;
  }> = [
    {
      id: 'dashboard',
      label: 'Ringkasan',
      icon: LayoutDashboard,
      visible: hasPermission(user.permissions, 'dashboard.view'),
    },
    {
      id: 'workspaces',
      label: 'Workspace',
      icon: FolderKanban,
      visible: hasPermission(user.permissions, 'workspaces.read'),
    },
    {
      id: 'users',
      label: 'Pengguna',
      icon: Users,
      visible: hasPermission(user.permissions, 'users.read'),
    },
    {
      id: 'roles',
      label: 'Peran & Izin',
      icon: Shield,
      visible: hasPermission(user.permissions, 'roles.read'),
    },
    {
      id: 'audit',
      label: 'Aktivitas',
      icon: Activity,
      visible: hasPermission(user.permissions, 'audit.read'),
    },
  ];

  const activeSectionAllowed =
    section === 'profile' ||
    navItems.some((item) => item.id === section && item.visible);

  const safeSection: AppSection = activeSectionAllowed ? section : 'profile';

  const renderSidebarContent = (showCloseButton: boolean) => (
    <Flex direction="column" h="full">
      {/* Brand */}
      <Flex
        h="64px"
        px="5"
        align="center"
        justify="space-between"
        borderBottomWidth="1px"
        borderColor="border.default"
        flexShrink={0}
      >
        <HStack gap="2.5">
          <Flex
            w="32px"
            h="32px"
            borderRadius="lg"
            bg="action.primary"
            color="action.primaryFg"
            align="center"
            justify="center"
            fontWeight="bold"
            fontSize="sm"
          >
            K
          </Flex>
          <Text fontSize="md" fontWeight="bold" letterSpacing="tight" color="fg.default" whiteSpace="nowrap">
            Karsa
          </Text>
        </HStack>
        {showCloseButton && (
          <IconButton
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu navigasi"
            color="fg.muted"
            _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
          >
            <X size={20} />
          </IconButton>
        )}
      </Flex>

      {/* Navigation */}
      <Stack as="nav" aria-label="Navigasi utama" flex="1" p="3" gap="1" overflowY="auto">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const active = safeSection === item.id;
            return (
              <Button
                key={item.id}
                type="button"
                variant="plain"
                justifyContent="flex-start"
                w="full"
                px="3"
                py="2.5"
                h="40px"
                gap="3"
                borderRadius="lg"
                fontSize="sm"
                fontWeight="medium"
                whiteSpace="nowrap"
                bg={active ? 'action.primary' : 'transparent'}
                color={active ? 'action.primaryFg' : 'fg.secondary'}
                _hover={
                  active
                    ? { bg: 'action.primaryHover' }
                    : { bg: 'bg.subtle', color: 'fg.default' }
                }
                onClick={() => handleNavigate(item.id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </Button>
            );
          })}

        <Separator my="2" borderColor="border.default" />

        <Button
          type="button"
          variant="plain"
          justifyContent="flex-start"
          w="full"
          px="3"
          py="2.5"
          h="40px"
          gap="3"
          borderRadius="lg"
          fontSize="sm"
          fontWeight="medium"
          whiteSpace="nowrap"
          bg={safeSection === 'profile' ? 'action.primary' : 'transparent'}
          color={safeSection === 'profile' ? 'action.primaryFg' : 'fg.secondary'}
          _hover={
            safeSection === 'profile'
              ? { bg: 'action.primaryHover' }
              : { bg: 'bg.subtle', color: 'fg.default' }
          }
          onClick={() => handleNavigate('profile')}
        >
          <UserCircle size={16} aria-hidden="true" />
          <span>Akun & Profil</span>
        </Button>
      </Stack>

      {/* Bottom User Card */}
      <Stack p="3" borderTopWidth="1px" borderColor="border.default" gap="2" flexShrink={0}>
        <chakra.button
          type="button"
          onClick={() => handleNavigate('profile')}
          display="flex"
          w="full"
          alignItems="center"
          gap="3"
          p="2"
          borderRadius="lg"
          textAlign="left"
          cursor="pointer"
          transition="background 0.15s ease"
          _hover={{ bg: 'bg.subtle' }}
        >
          <Avatar name={user.name} src={user.avatarUrl} size="sm" />
          <Box minW="0" flex="1">
            <Text fontSize="sm" fontWeight="medium" color="fg.default" truncate>
              {user.name}
            </Text>
            <Text fontSize="xs" color="fg.muted" truncate>
              {user.roleName}
            </Text>
          </Box>
        </chakra.button>

        <Button
          type="button"
          variant="outline"
          size="xs"
          w="full"
          h="34px"
          borderRadius="lg"
          borderColor="border.input"
          color="fg.secondary"
          _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
          onClick={() => void handleLogout()}
          whiteSpace="nowrap"
        >
          <LogOut size={14} aria-hidden="true" />
          <span>Keluar</span>
        </Button>
      </Stack>
    </Flex>
  );

  return (
    <Flex minH="100vh" bg="bg.canvas" color="fg.default">
      {/* Desktop Sidebar */}
      <Box
        as="aside"
        display={{ base: 'none', lg: 'flex' }}
        w="256px"
        flexShrink={0}
        flexDirection="column"
        bg="bg.surface"
        borderRightWidth="1px"
        borderColor="border.default"
        position="sticky"
        top="0"
        h="100vh"
      >
        {renderSidebarContent(false)}
      </Box>

      {/* Mobile Drawer */}
      <Drawer.Root
        open={mobileMenuOpen}
        placement="start"
        onOpenChange={(e) => setMobileMenuOpen(e.open)}
      >
        <Portal>
          <Drawer.Backdrop bg="blackAlpha.600" />
          <Drawer.Positioner>
            <Drawer.Content
              w="256px"
              maxW="82vw"
              bg="bg.surface"
              borderRightWidth="1px"
              borderColor="border.default"
              p="0"
            >
              {renderSidebarContent(true)}
            </Drawer.Content>
          </Drawer.Positioner>
        </Portal>
      </Drawer.Root>

      {/* Main Content Area */}
      <Flex flex="1" direction="column" minW="0">
        {/* Top Bar */}
        <Flex
          as="header"
          position="sticky"
          top="0"
          zIndex={30}
          h="64px"
          px={{ base: '4', sm: '6', lg: '8' }}
          align="center"
          justify="space-between"
          gap="4"
          bg="bg.header"
          backdropFilter="blur(8px)"
          borderBottomWidth="1px"
          borderColor="border.default"
        >
          <HStack gap="3" minW="0">
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              display={{ base: 'inline-flex', lg: 'none' }}
              ml="-2"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              color="fg.secondary"
              _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
            >
              <Menu size={20} />
            </IconButton>

            <HStack gap="2" fontSize="sm" minW="0">
              <Text color="fg.subtle" display={{ base: 'none', sm: 'inline' }} whiteSpace="nowrap">
                Ruang Kerja
              </Text>
              <Text color="border.input" display={{ base: 'none', sm: 'inline' }} aria-hidden="true">
                /
              </Text>
              {safeSection === 'workspaces' && selectedWorkspace ? (
                <>
                  <Button
                    type="button"
                    variant="plain"
                    size="sm"
                    h="auto"
                    p="0"
                    fontWeight="normal"
                    color="fg.muted"
                    _hover={{ color: 'fg.default' }}
                    whiteSpace="nowrap"
                    onClick={() => setSelectedWorkspace(null)}
                  >
                    Workspace
                  </Button>
                  <Text color="border.input" aria-hidden="true">
                    /
                  </Text>
                  <Text fontWeight="semibold" color="fg.default" truncate>
                    {selectedWorkspace.name}
                  </Text>
                </>
              ) : (
                <Text fontWeight="semibold" color="fg.default" truncate>
                  {SECTION_LABELS[safeSection]}
                </Text>
              )}
            </HStack>
          </HStack>

          <HStack gap="2" flexShrink={0}>
            <IconButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => void handleToggleTheme()}
              aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              color="fg.secondary"
              _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </IconButton>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              h="auto"
              py="1"
              pl="1"
              pr="2"
              gap="2.5"
              borderRadius="lg"
              onClick={() => handleNavigate('profile')}
              aria-label="Buka halaman akun dan profil"
              _hover={{ bg: 'bg.subtle' }}
            >
              <Avatar name={user.name} src={user.avatarUrl} size="xs" />
              <Text
                display={{ base: 'none', sm: 'inline' }}
                fontSize="xs"
                fontWeight="medium"
                color="fg.default"
                maxW="140px"
                truncate
              >
                {user.name}
              </Text>
            </Button>
          </HStack>
        </Flex>

        {/* Active View */}
        <Box
          as="main"
          flex="1"
          px={{ base: '4', sm: '6', lg: '8' }}
          py="6"
          maxW="1440px"
          w="full"
          mx="auto"
        >
          {safeSection === 'dashboard' && (
            <DashboardView user={user} theme={theme} onNavigate={handleNavigate} />
          )}
          {safeSection === 'workspaces' && (
            <WorkspacesView
              currentUser={user}
              selectedWorkspaceId={selectedWorkspace?.id ?? null}
              onSelectWorkspace={setSelectedWorkspace}
            />
          )}
          {safeSection === 'users' && <UsersView currentUser={user} />}
          {safeSection === 'roles' && (
            <RolesView
              currentUser={user}
              onPermissionsChanged={async () => {
                await refreshAuthStatus();
              }}
            />
          )}
          {safeSection === 'audit' && <AuditLogsView />}
          {safeSection === 'profile' && (
            <ProfileView
              user={user}
              onUserUpdated={(updated) => {
                setUser(updated);
                applyThemeClass(updated.theme);
              }}
              onSessionRevokedCurrent={() => {
                setMemoryToken(null);
                setUser(null);
                setSection('dashboard');
              }}
            />
          )}
        </Box>
      </Flex>
    </Flex>
  );
}
