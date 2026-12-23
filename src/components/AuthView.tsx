'use client';

import { useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Field,
  Flex,
  Grid,
  GridItem,
  Heading,
  HStack,
  IconButton,
  Image,
  Input,
  Separator,
  SimpleGrid,
  Stack,
  Text,
} from '@chakra-ui/react';
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { apiRequest, setMemoryToken } from '../lib/api';
import { evaluatePasswordStrength } from '../lib/validation';
import type { AuthUser, ThemeMode } from '../types';

interface AuthViewProps {
  initialized: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const ARCH_IMAGE = '/images/auth_workspace_architecture_1798059892433.jpg';

export function AuthView({ initialized, theme, onToggleTheme, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Teknologi & Infrastruktur');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [seedSampleTeam, setSeedSampleTeam] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);

  const isSetup = !initialized;
  const passwordEval = evaluatePasswordStrength(password);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (isSetup || mode === 'register') {
      if (password.length < 8) {
        setError('Kata sandi minimal 8 karakter.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Konfirmasi kata sandi tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isSetup) {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/setup', {
          method: 'POST',
          body: {
            name: name.trim(),
            email: email.trim(),
            password,
            department: department.trim() || 'Teknologi & Infrastruktur',
            seedSampleTeam,
          },
        });
        setMemoryToken(res.token);
        onAuthenticated(res.user);
        return;
      }

      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: { email: email.trim(), password },
        });
        setMemoryToken(res.token);
        onAuthenticated(res.user);
        return;
      }

      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          password,
          department: department.trim() || 'Umum',
        },
      });
      setMemoryToken(res.token);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses permintaan autentikasi.');
    } finally {
      setSubmitting(false);
    }
  }

  const strengthColor =
    passwordEval.score >= 4 ? 'green.600' : passwordEval.score === 3 ? 'blue.600' : 'orange.500';

  return (
    <Grid
      minH="100vh"
      templateColumns={{ base: '1fr', lg: 'repeat(12, 1fr)' }}
      bg="bg.canvas"
      color="fg.default"
    >
      {/* Left Architectural Panel */}
      <GridItem
        as="aside"
        display={{ base: 'none', lg: 'flex' }}
        colSpan={{ lg: 5, xl: 6 }}
        position="relative"
        overflow="hidden"
        bg="#0F172A"
        alignItems="stretch"
      >
        {!imageFailed ? (
          <Image
            src={ARCH_IMAGE}
            alt="Interior kantor modern Karsa"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            position="absolute"
            inset="0"
            w="full"
            h="full"
            objectFit="cover"
          />
        ) : (
          <Box
            position="absolute"
            inset="0"
            bgGradient="to-br"
            gradientFrom="#1E293B"
            gradientVia="#0F172A"
            gradientTo="#020617"
          />
        )}
        <Box
          position="absolute"
          inset="0"
          background="linear-gradient(to top, rgba(2, 6, 23, 0.92), rgba(15, 23, 42, 0.5), rgba(15, 23, 42, 0.2))"
        />

        <Flex
          position="relative"
          zIndex={1}
          direction="column"
          justify="space-between"
          p="12"
          color="white"
          w="full"
        >
          <HStack gap="2.5">
            <Flex
              w="32px"
              h="32px"
              borderRadius="lg"
              bg="white"
              color="#0F172A"
              align="center"
              justify="center"
              fontWeight="bold"
              fontSize="sm"
            >
              K
            </Flex>
            <Text fontSize="lg" fontWeight="bold" letterSpacing="tight" whiteSpace="nowrap">
              Karsa
            </Text>
          </HStack>

          <Stack maxW="lg" gap="5">
            <Heading
              as="h1"
              fontSize={{ lg: '3xl', xl: '4xl' }}
              fontWeight="semibold"
              letterSpacing="tight"
              lineHeight="1.2"
              css={{ textWrap: 'balance' }}
            >
              Kontrol akses tim yang tertata dalam satu ruang kerja.
            </Heading>
            <Text fontSize={{ lg: 'sm', xl: 'md' }} color="gray.200" lineHeight="relaxed">
              Kelola pengguna, atur matriks izin berbasis peran, pantau audit aktivitas, dan simpan seluruh data secara lokal dengan SQLite.
            </Text>
            <SimpleGrid
              columns={3}
              gap="6"
              pt="4"
              borderTopWidth="1px"
              borderColor="whiteAlpha.300"
              fontSize="xs"
            >
              <Box>
                <Text fontWeight="semibold" color="white" fontSize="md" fontVariantNumeric="tabular-nums">
                  4
                </Text>
                <Text color="gray.300" mt="0.5">
                  Peran Bawaan
                </Text>
              </Box>
              <Box>
                <Text fontWeight="semibold" color="white" fontSize="md" fontVariantNumeric="tabular-nums">
                  12
                </Text>
                <Text color="gray.300" mt="0.5">
                  Izin Granular
                </Text>
              </Box>
              <Box>
                <Text fontWeight="semibold" color="white" fontSize="md">
                  SQLite
                </Text>
                <Text color="gray.300" mt="0.5">
                  Persistensi Lokal
                </Text>
              </Box>
            </SimpleGrid>
          </Stack>
        </Flex>
      </GridItem>

      {/* Right Form Panel */}
      <GridItem as="main" colSpan={{ lg: 7, xl: 6 }} display="flex" flexDirection="column">
        <Flex
          align="center"
          justify="space-between"
          px={{ base: '6', sm: '10' }}
          h="64px"
          borderBottomWidth={{ base: '1px', lg: '0' }}
          borderColor="border.default"
        >
          <HStack display={{ base: 'flex', lg: 'none' }} gap="2">
            <Flex
              w="28px"
              h="28px"
              borderRadius="md"
              bg="action.primary"
              color="action.primaryFg"
              align="center"
              justify="center"
              fontWeight="bold"
              fontSize="xs"
            >
              K
            </Flex>
            <Text fontSize="md" fontWeight="bold" letterSpacing="tight" whiteSpace="nowrap">
              Karsa
            </Text>
          </HStack>
          <Box display={{ base: 'none', lg: 'block' }} />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
            color="fg.secondary"
            _hover={{ bg: 'bg.subtle', color: 'fg.default' }}
            fontSize="xs"
            fontWeight="medium"
          >
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            <span>{theme === 'dark' ? 'Terang' : 'Gelap'}</span>
          </Button>
        </Flex>

        <Flex flex="1" align="center" justify="center" px={{ base: '6', sm: '12' }} py="10">
          <Stack w="full" maxW="md" gap="6">
            <Stack gap="2">
              <Text fontSize="xs" fontWeight="medium" color="accent.link">
                {isSetup ? 'Konfigurasi Awal' : mode === 'login' ? 'Akses Akun' : 'Registrasi Anggota'}
              </Text>
              <Heading
                as="h2"
                fontSize={{ base: '2xl', sm: '3xl' }}
                fontWeight="semibold"
                letterSpacing="tight"
                color="fg.default"
                css={{ textWrap: 'balance' }}
              >
                {isSetup
                  ? 'Klaim Akun Administrator'
                  : mode === 'login'
                    ? 'Masuk ke Karsa'
                    : 'Buat Akun Baru'}
              </Heading>
              <Text fontSize="sm" color="fg.muted" lineHeight="relaxed">
                {isSetup
                  ? 'Belum ada akun terdaftar di basis data SQLite. Daftarkan Administrator pertama untuk mulai mengelola sistem.'
                  : mode === 'login'
                    ? 'Gunakan email dan kata sandi akun Anda untuk membuka dashboard.'
                    : 'Akun baru akan mendapatkan peran dasar Pengamat hingga diperbarui oleh Administrator.'}
              </Text>
            </Stack>

            {!isSetup && (
              <SimpleGrid
                role="tablist"
                aria-label="Mode autentikasi"
                columns={2}
                p="1"
                borderRadius="lg"
                bg="bg.segment"
                gap="1"
              >
                <Button
                  type="button"
                  role="tab"
                  size="sm"
                  variant="plain"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  borderRadius="md"
                  bg={mode === 'login' ? 'bg.surface' : 'transparent'}
                  color={mode === 'login' ? 'fg.default' : 'fg.muted'}
                  boxShadow={mode === 'login' ? 'xs' : 'none'}
                  _hover={{ color: 'fg.default' }}
                  whiteSpace="nowrap"
                >
                  Masuk
                </Button>
                <Button
                  type="button"
                  role="tab"
                  size="sm"
                  variant="plain"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  borderRadius="md"
                  bg={mode === 'register' ? 'bg.surface' : 'transparent'}
                  color={mode === 'register' ? 'fg.default' : 'fg.muted'}
                  boxShadow={mode === 'register' ? 'xs' : 'none'}
                  _hover={{ color: 'fg.default' }}
                  whiteSpace="nowrap"
                >
                  Daftar
                </Button>
              </SimpleGrid>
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
                py="3"
                px="4"
              >
                <Alert.Description>{error}</Alert.Description>
              </Alert.Root>
            )}

            <Box as="form" onSubmit={handleSubmit}>
              <Stack gap="4">
                {(isSetup || mode === 'register') && (
                  <Field.Root required>
                    <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                      Nama Lengkap
                    </Field.Label>
                    <Input
                      id="auth-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Raka Pratama"
                      bg="bg.surface"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      _placeholder={{ color: 'fg.subtle' }}
                    />
                  </Field.Root>
                )}

                <Field.Root required>
                  <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                    Alamat Email
                  </Field.Label>
                  <Input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@perusahaan.id"
                    bg="bg.surface"
                    borderColor="border.input"
                    color="fg.default"
                    borderRadius="lg"
                    _placeholder={{ color: 'fg.subtle' }}
                  />
                </Field.Root>

                {(isSetup || mode === 'register') && (
                  <Field.Root>
                    <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                      Departemen
                    </Field.Label>
                    <Input
                      id="auth-dept"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="Contoh: Operasional"
                      bg="bg.surface"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      _placeholder={{ color: 'fg.subtle' }}
                    />
                  </Field.Root>
                )}

                <Field.Root required>
                  <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                    Kata Sandi
                  </Field.Label>
                  <Box position="relative" w="full">
                    <Input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetup || mode === 'register' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetup || mode === 'register' ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
                      pr="11"
                      bg="bg.surface"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      _placeholder={{ color: 'fg.subtle' }}
                    />
                    <IconButton
                      type="button"
                      variant="ghost"
                      size="xs"
                      position="absolute"
                      right="1.5"
                      top="50%"
                      transform="translateY(-50%)"
                      color="fg.muted"
                      _hover={{ color: 'fg.default', bg: 'transparent' }}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </IconButton>
                  </Box>

                  {(isSetup || mode === 'register') && password.length > 0 && (
                    <Stack mt="2" gap="1.5" w="full">
                      <SimpleGrid columns={4} gap="1">
                        {[1, 2, 3, 4].map((step) => (
                          <Box
                            key={step}
                            h="4px"
                            borderRadius="full"
                            transition="background 0.2s ease"
                            bg={passwordEval.score >= step ? strengthColor : 'border.default'}
                          />
                        ))}
                      </SimpleGrid>
                      <Text fontSize="xs" color="fg.muted">
                        Kekuatan sandi:{' '}
                        <Text as="span" fontWeight="medium" color="fg.default">
                          {passwordEval.label}
                        </Text>
                      </Text>
                    </Stack>
                  )}
                </Field.Root>

                {(isSetup || mode === 'register') && (
                  <Field.Root required>
                    <Field.Label fontSize="sm" fontWeight="medium" color="fg.secondary">
                      Konfirmasi Kata Sandi
                    </Field.Label>
                    <Input
                      id="auth-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      bg="bg.surface"
                      borderColor="border.input"
                      color="fg.default"
                      borderRadius="lg"
                      _placeholder={{ color: 'fg.subtle' }}
                    />
                  </Field.Root>
                )}

                {isSetup && (
                  <Box
                    p="3.5"
                    borderRadius="lg"
                    borderWidth="1px"
                    borderColor="border.default"
                    bg="bg.surface"
                  >
                    <Checkbox.Root
                      checked={seedSampleTeam}
                      onCheckedChange={(details) => setSeedSampleTeam(Boolean(details.checked))}
                      colorPalette="blue"
                      alignItems="flex-start"
                    >
                      <Checkbox.HiddenInput />
                      <Checkbox.Control mt="0.5" />
                      <Checkbox.Label fontSize="xs" lineHeight="relaxed" color="fg.secondary" fontWeight="normal">
                        <Text as="span" display="block" fontWeight="medium" color="fg.default">
                          Isi contoh data tim dan log awal
                        </Text>
                        Menambahkan 6 profil anggota tim tanpa kata sandi bawaan agar tampilan dashboard langsung siap ditinjau.
                      </Checkbox.Label>
                    </Checkbox.Root>
                  </Box>
                )}

                <Button
                  type="submit"
                  w="full"
                  loading={submitting}
                  loadingText="Memproses..."
                  bg="action.primary"
                  color="action.primaryFg"
                  _hover={{ bg: 'action.primaryHover' }}
                  borderRadius="lg"
                  fontSize="sm"
                  fontWeight="semibold"
                  whiteSpace="nowrap"
                >
                  {isSetup
                    ? 'Aktifkan Ruang Kerja Admin'
                    : mode === 'login'
                      ? 'Masuk ke Dashboard'
                      : 'Daftar Akun'}
                </Button>
              </Stack>
            </Box>

            <Separator borderColor="border.default" />

            <HStack gap="2" fontSize="xs" color="fg.muted">
              {isSetup ? (
                <>
                  <Box color="status.active" flexShrink={0}>
                    <ShieldCheck size={16} />
                  </Box>
                  <Text>Pengaturan ini otomatis dikunci setelah Administrator pertama terdaftar.</Text>
                </>
              ) : (
                <>
                  <Box color="fg.subtle" flexShrink={0}>
                    <Lock size={16} />
                  </Box>
                  <Text>Kata sandi dienkripsi dengan scrypt dan sesi disimpan ter-hash di SQLite.</Text>
                </>
              )}
            </HStack>
          </Stack>
        </Flex>
      </GridItem>
    </Grid>
  );
}
