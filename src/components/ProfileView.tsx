'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Field,
  Flex,
  Heading,
  HStack,
  Input,
  NativeSelect,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
} from '@chakra-ui/react';
import { Check, Laptop, LogOut, Moon, Sun } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  evaluatePasswordStrength,
  formatDateTimeId,
  formatRelativeTimeId,
  validateUserProfileInput,
} from '../lib/validation';
import type { AuthUser, ProfileTab, ThemeMode, UserSession } from '../types';
import { Avatar } from './Avatar';

interface ProfileViewProps {
  user: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onSessionRevokedCurrent: () => void;
}

const PRESET_AVATARS = [
  { label: 'Potret 1', url: '/images/avatar_indonesian_admin_1798059893135.jpg' },
  { label: 'Potret 2', url: '/images/avatar_indonesian_manager_1798059892968.jpg' },
  { label: 'Potret 3', url: '/images/avatar_indonesian_editor_1798059893058.jpg' },
  { label: 'Potret 4', url: '/images/avatar_indonesian_viewer_1798059894028.jpg' },
  { label: 'Inisial', url: '' },
];

export function ProfileView({ user, onUserUpdated, onSessionRevokedCurrent }: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<ProfileTab>('personal');

  // Personal profile state
  const [name, setName] = useState(user.name);
  const [department, setDepartment] = useState(user.department);
  const [jobTitle, setJobTitle] = useState(user.jobTitle);
  const [phone, setPhone] = useState(user.phone);
  const [bio, setBio] = useState(user.bio);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Active sessions state
  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  // Preferences state
  const [theme, setTheme] = useState<ThemeMode>(user.theme);
  const [timezone, setTimezone] = useState(user.timezone || 'Asia/Jakarta');
  const [notifyEmail, setNotifyEmail] = useState(user.notifyEmail);
  const [notifySecurity, setNotifySecurity] = useState(user.notifySecurity);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Feedback
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setName(user.name);
    setDepartment(user.department);
    setJobTitle(user.jobTitle);
    setPhone(user.phone);
    setBio(user.bio);
    setAvatarUrl(user.avatarUrl);
    setTheme(user.theme);
    setTimezone(user.timezone || 'Asia/Jakarta');
    setNotifyEmail(user.notifyEmail);
    setNotifySecurity(user.notifySecurity);
  }, [user]);

  async function loadSessions() {
    setLoadingSessions(true);
    try {
      const res = await apiRequest<{ sessions: UserSession[] }>('/api/profile/sessions');
      setSessions(res.sessions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar sesi aktif.');
    } finally {
      setLoadingSessions(false);
    }
  }

  useEffect(() => {
    if (activeTab === 'security') {
      void loadSessions();
    }
  }, [activeTab]);

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const validationError = validateUserProfileInput({
      name,
      phone,
      department,
      jobTitle,
      bio,
      avatarUrl,
    });
    if (validationError) {
      setError(validationError);
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/profile', {
        method: 'PATCH',
        body: {
          name: name.trim(),
          department: department.trim(),
          jobTitle: jobTitle.trim(),
          phone: phone.trim(),
          bio: bio.trim(),
          avatarUrl: avatarUrl.trim(),
        },
      });
      onUserUpdated(res.user);
      setNotice('Profil pribadi berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      await apiRequest('/api/profile/password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNotice('Kata sandi berhasil diperbarui. Sesi perangkat lain telah dicabut.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.');
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; revokedCurrent: boolean }>(
        `/api/profile/sessions/${sessionId}`,
        { method: 'DELETE' },
      );
      if (res.revokedCurrent) {
        onSessionRevokedCurrent();
        return;
      }
      setNotice('Sesi perangkat telah dicabut.');
      await loadSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencabut sesi.');
    }
  }

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ user: AuthUser }>('/api/profile/preferences', {
        method: 'PATCH',
        body: {
          theme,
          timezone,
          notifyEmail,
          notifySecurity,
        },
      });
      onUserUpdated(res.user);
      setNotice('Preferensi akun berhasil disimpan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan preferensi.');
    } finally {
      setSavingPrefs(false);
    }
  }

  const pwdEval = evaluatePasswordStrength(newPassword);

  const tabs: Array<{ id: ProfileTab; label: string }> = [
    { id: 'personal', label: 'Profil Pribadi' },
    { id: 'security', label: 'Keamanan & Sesi' },
    { id: 'preferences', label: 'Preferensi' },
  ];

  return (
    <Stack gap="6" maxW="4xl">
      <Box>
        <Heading as="h1" fontSize="2xl" fontWeight="semibold" letterSpacing="tight" color="fg.default">
          Akun & Profil
        </Heading>
        <Text fontSize="sm" color="fg.muted" mt="1">
          Kelola identitas akun, kata sandi, sesi perangkat aktif, dan preferensi tampilan Anda.
        </Text>
      </Box>

      {/* Account Header Summary */}
      <Flex
        p={{ base: '5', sm: '6' }}
        borderRadius="xl"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.default"
        direction={{ base: 'column', sm: 'row' }}
        align={{ sm: 'center' }}
        gap="5"
      >
        <Avatar name={name || user.name} src={avatarUrl} size="xl" />
        <Stack gap="1" minW="0" flex="1">
          <Heading as="h2" fontSize="xl" fontWeight="semibold" color="fg.default" truncate>
            {user.name}
          </Heading>
          <Text fontSize="sm" color="fg.secondary" truncate>
            {user.email}
          </Text>
          <Text fontSize="xs" color="fg.muted">
            <Text as="span" fontWeight="medium" color="fg.default">
              {user.roleName}
            </Text>
            <Text as="span" mx="1.5" aria-hidden="true">
              ·
            </Text>
            <span>{user.department}</span>
            <Text as="span" mx="1.5" aria-hidden="true">
              ·
            </Text>
            <span>Bergabung {formatDateTimeId(user.createdAt)}</span>
          </Text>
        </Stack>
      </Flex>

      {/* Tabs */}
      <HStack
        role="tablist"
        aria-label="Pengaturan akun"
        gap="1"
        p="1"
        borderRadius="lg"
        bg="bg.segment"
        w="fit-content"
        overflowX="auto"
        maxW="full"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              role="tab"
              type="button"
              size="sm"
              variant="plain"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setError(null);
                setNotice(null);
              }}
              px="4"
              borderRadius="md"
              fontSize={{ base: 'xs', sm: 'sm' }}
              bg={active ? 'bg.surface' : 'transparent'}
              color={active ? 'fg.default' : 'fg.muted'}
              boxShadow={active ? 'xs' : 'none'}
              _hover={{ color: 'fg.default' }}
              whiteSpace="nowrap"
              flexShrink={0}
            >
              {tab.label}
            </Button>
          );
        })}
      </HStack>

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

      {/* Personal Tab */}
      {activeTab === 'personal' && (
        <Box
          as="form"
          onSubmit={handleSaveProfile}
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          overflow="hidden"
        >
          <Stack p={{ base: '5', sm: '6' }} gap="6">
            <Box>
              <Text fontSize="sm" fontWeight="medium" color="fg.default" mb="2">
                Foto Profil
              </Text>
              <Flex flexWrap="wrap" align="center" gap="3">
                {PRESET_AVATARS.map((preset) => {
                  const selected = avatarUrl === preset.url;
                  return (
                    <Button
                      key={preset.label}
                      type="button"
                      variant="outline"
                      size="sm"
                      h="auto"
                      px="2.5"
                      py="1.5"
                      gap="2"
                      borderRadius="lg"
                      borderColor={selected ? 'blue.600' : 'border.input'}
                      bg={selected ? 'accent.softBg' : 'transparent'}
                      color={selected ? 'accent.softFg' : 'fg.secondary'}
                      fontSize="xs"
                      fontWeight="medium"
                      _hover={{ bg: selected ? 'accent.softBg' : 'bg.subtle' }}
                      onClick={() => setAvatarUrl(preset.url)}
                    >
                      <Avatar name={name || user.name} src={preset.url} size="xs" />
                      <span>{preset.label}</span>
                    </Button>
                  );
                })}
              </Flex>
            </Box>

            <SimpleGrid columns={{ base: 1, sm: 2 }} gap="4">
              <Field.Root required>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Nama Lengkap
                </Field.Label>
                <Input
                  id="p-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>

              <Field.Root>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Nomor Telepon
                </Field.Label>
                <Input
                  id="p-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+62 812-3456-7890"
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>

              <Field.Root>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Departemen
                </Field.Label>
                <Input
                  id="p-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>

              <Field.Root>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Jabatan
                </Field.Label>
                <Input
                  id="p-title"
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>
            </SimpleGrid>

            <Field.Root>
              <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                URL Foto Kustom (Opsional)
              </Field.Label>
              <Input
                id="p-avatar-url"
                type="text"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://contoh.id/foto.jpg"
                bg="bg.input"
                borderColor="border.input"
                color="fg.default"
                borderRadius="lg"
              />
            </Field.Root>

            <Field.Root>
              <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                Bio Singkat
              </Field.Label>
              <Textarea
                id="p-bio"
                rows={2}
                maxLength={320}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tuliskan peran atau fokus kerja Anda saat ini."
                bg="bg.input"
                borderColor="border.input"
                color="fg.default"
                borderRadius="lg"
                resize="none"
              />
              <Text fontSize="xs" color="fg.subtle" textAlign="end" w="full" fontVariantNumeric="tabular-nums">
                {bio.length}/320 karakter
              </Text>
            </Field.Root>
          </Stack>

          <Flex
            px={{ base: '5', sm: '6' }}
            py="4"
            borderTopWidth="1px"
            borderColor="border.default"
            bg="bg.footer"
            justify="flex-end"
          >
            <Button
              type="submit"
              loading={savingProfile}
              loadingText="Menyimpan..."
              bg="action.primary"
              color="action.primaryFg"
              _hover={{ bg: 'action.primaryHover' }}
              borderRadius="lg"
              size="sm"
              whiteSpace="nowrap"
            >
              Simpan Profil
            </Button>
          </Flex>
        </Box>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <Stack gap="6">
          <Box
            as="form"
            onSubmit={handleChangePassword}
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            overflow="hidden"
          >
            <Box px={{ base: '5', sm: '6' }} py="4" borderBottomWidth="1px" borderColor="border.default">
              <Heading as="h3" fontSize="md" fontWeight="semibold" color="fg.default">
                Ubah Kata Sandi
              </Heading>
              <Text fontSize="xs" color="fg.muted" mt="0.5">
                Demi keamanan, mengubah kata sandi akan otomatis mengeluarkan sesi di perangkat lain.
              </Text>
            </Box>

            <Stack p={{ base: '5', sm: '6' }} gap="4" maxW="md">
              <Field.Root required>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Kata Sandi Saat Ini
                </Field.Label>
                <Input
                  id="sec-current"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>

              <Field.Root required>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Kata Sandi Baru
                </Field.Label>
                <Input
                  id="sec-new"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
                {newPassword.length > 0 && (
                  <Text fontSize="xs" color="fg.muted" mt="1">
                    Kekuatan:{' '}
                    <Text as="span" fontWeight="medium" color="fg.default">
                      {pwdEval.label}
                    </Text>
                  </Text>
                )}
              </Field.Root>

              <Field.Root required>
                <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                  Konfirmasi Kata Sandi Baru
                </Field.Label>
                <Input
                  id="sec-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                />
              </Field.Root>
            </Stack>

            <Flex
              px={{ base: '5', sm: '6' }}
              py="4"
              borderTopWidth="1px"
              borderColor="border.default"
              bg="bg.footer"
              justify="flex-end"
            >
              <Button
                type="submit"
                loading={savingPassword}
                loadingText="Memperbarui..."
                bg="action.primary"
                color="action.primaryFg"
                _hover={{ bg: 'action.primaryHover' }}
                borderRadius="lg"
                size="sm"
                whiteSpace="nowrap"
              >
                Perbarui Kata Sandi
              </Button>
            </Flex>
          </Box>

          {/* Active Sessions List */}
          <Box
            borderRadius="xl"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.default"
            overflow="hidden"
          >
            <Box px={{ base: '5', sm: '6' }} py="4" borderBottomWidth="1px" borderColor="border.default">
              <Heading as="h3" fontSize="md" fontWeight="semibold" color="fg.default">
                Sesi Perangkat Aktif
              </Heading>
              <Text fontSize="xs" color="fg.muted" mt="0.5">
                Daftar sesi masuk yang tercatat dan masih berlaku di SQLite.
              </Text>
            </Box>

            {loadingSessions ? (
              <Box p="6" fontSize="sm" color="fg.muted">
                Memuat daftar sesi...
              </Box>
            ) : sessions.length === 0 ? (
              <Box p="6" fontSize="sm" color="fg.muted">
                Tidak ada sesi aktif lainnya.
              </Box>
            ) : (
              <Box as="ul" listStyleType="none" m="0" p="0">
                {sessions.map((s, idx) => (
                  <Flex
                    as="li"
                    key={s.id}
                    px={{ base: '5', sm: '6' }}
                    py="4"
                    align="center"
                    justify="space-between"
                    gap="4"
                    borderTopWidth={idx === 0 ? '0' : '1px'}
                    borderColor="border.row"
                  >
                    <HStack align="flex-start" gap="3" minW="0">
                      <Box color="fg.subtle" mt="0.5" flexShrink={0} aria-hidden="true">
                        <Laptop size={20} />
                      </Box>
                      <Box minW="0">
                        <Text fontSize="sm" fontWeight="medium" color="fg.default">
                          {s.deviceLabel}
                          {s.isCurrent && (
                            <Text as="span" ml="2" fontSize="xs" fontWeight="medium" color="status.active">
                              Sesi saat ini
                            </Text>
                          )}
                        </Text>
                        <Text fontSize="xs" color="fg.muted" fontVariantNumeric="tabular-nums" mt="0.5">
                          IP {s.ipAddress} · Aktif {formatRelativeTimeId(s.lastSeenAt)}
                        </Text>
                      </Box>
                    </HStack>

                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      borderRadius="lg"
                      borderColor="border.input"
                      color="fg.secondary"
                      _hover={{
                        bg: 'status.dangerBg',
                        borderColor: 'status.dangerBorder',
                        color: 'status.danger',
                      }}
                      onClick={() => void handleRevokeSession(s.id)}
                      whiteSpace="nowrap"
                    >
                      <LogOut size={14} />
                      <span>{s.isCurrent ? 'Keluar' : 'Cabut'}</span>
                    </Button>
                  </Flex>
                ))}
              </Box>
            )}
          </Box>
        </Stack>
      )}

      {/* Preferences Tab */}
      {activeTab === 'preferences' && (
        <Box
          as="form"
          onSubmit={handleSavePreferences}
          borderRadius="xl"
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.default"
          overflow="hidden"
        >
          <Stack p={{ base: '5', sm: '6' }} gap="6">
            <Box>
              <Text fontSize="sm" fontWeight="medium" color="fg.default" mb="2">
                Tema Tampilan
              </Text>
              <SimpleGrid columns={2} gap="3" maxW="sm">
                <Button
                  type="button"
                  variant="outline"
                  h="44px"
                  borderRadius="lg"
                  borderColor={theme === 'light' ? 'blue.600' : 'border.input'}
                  bg={theme === 'light' ? 'accent.softBg' : 'transparent'}
                  color={theme === 'light' ? 'accent.softFg' : 'fg.secondary'}
                  _hover={{ bg: theme === 'light' ? 'accent.softBg' : 'bg.subtle' }}
                  onClick={() => setTheme('light')}
                >
                  <Sun size={16} />
                  <span>Terang</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  h="44px"
                  borderRadius="lg"
                  borderColor={theme === 'dark' ? 'blue.600' : 'border.input'}
                  bg={theme === 'dark' ? 'accent.softBg' : 'transparent'}
                  color={theme === 'dark' ? 'accent.softFg' : 'fg.secondary'}
                  _hover={{ bg: theme === 'dark' ? 'accent.softBg' : 'bg.subtle' }}
                  onClick={() => setTheme('dark')}
                >
                  <Moon size={16} />
                  <span>Gelap</span>
                </Button>
              </SimpleGrid>
            </Box>

            <Field.Root maxW="sm">
              <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                Zona Waktu
              </Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field
                  id="pref-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  bg="bg.input"
                  borderColor="border.input"
                  color="fg.default"
                  borderRadius="lg"
                >
                  <option value="Asia/Jakarta">WIB — Asia/Jakarta (UTC+7)</option>
                  <option value="Asia/Makassar">WITA — Asia/Makassar (UTC+8)</option>
                  <option value="Asia/Jayapura">WIT — Asia/Jayapura (UTC+9)</option>
                  <option value="UTC">UTC (Universal)</option>
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
            </Field.Root>

            <Stack gap="3" pt="4" borderTopWidth="1px" borderColor="border.default">
              <Text fontSize="sm" fontWeight="medium" color="fg.default">
                Pemberitahuan Akun
              </Text>

              <Checkbox.Root
                checked={notifyEmail}
                onCheckedChange={(details) => setNotifyEmail(Boolean(details.checked))}
                colorPalette="blue"
                justifyContent="space-between"
                w="full"
              >
                <Checkbox.HiddenInput />
                <Box flex="1">
                  <Text fontSize="sm" fontWeight="medium" color="fg.default">
                    Ringkasan Email Mingguan
                  </Text>
                  <Text fontSize="xs" color="fg.muted">
                    Terima laporan singkat mengenai pertumbuhan pengguna dan perubahan peran.
                  </Text>
                </Box>
                <Checkbox.Control />
              </Checkbox.Root>

              <Checkbox.Root
                checked={notifySecurity}
                onCheckedChange={(details) => setNotifySecurity(Boolean(details.checked))}
                colorPalette="blue"
                justifyContent="space-between"
                w="full"
              >
                <Checkbox.HiddenInput />
                <Box flex="1">
                  <Text fontSize="sm" fontWeight="medium" color="fg.default">
                    Peringatan Keamanan
                  </Text>
                  <Text fontSize="xs" color="fg.muted">
                    Dapatkan penanda saat terjadi perubahan kata sandi atau sesi perangkat baru.
                  </Text>
                </Box>
                <Checkbox.Control />
              </Checkbox.Root>
            </Stack>
          </Stack>

          <Flex
            px={{ base: '5', sm: '6' }}
            py="4"
            borderTopWidth="1px"
            borderColor="border.default"
            bg="bg.footer"
            justify="flex-end"
          >
            <Button
              type="submit"
              loading={savingPrefs}
              loadingText="Menyimpan..."
              bg="action.primary"
              color="action.primaryFg"
              _hover={{ bg: 'action.primaryHover' }}
              borderRadius="lg"
              size="sm"
              whiteSpace="nowrap"
            >
              Simpan Preferensi
            </Button>
          </Flex>
        </Box>
      )}
    </Stack>
  );
}
