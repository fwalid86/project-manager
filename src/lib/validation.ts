export interface PasswordEvaluation {
  score: number;
  label: 'Sangat Lemah' | 'Lemah' | 'Cukup' | 'Kuat';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  if (normalized.length < 5 || normalized.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function isValidPassword(password: string): boolean {
  return typeof password === 'string' && password.length >= 8 && password.length <= 128;
}

export function evaluatePasswordStrength(password: string): PasswordEvaluation {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  let score = 0;
  if (checks.minLength) score += 1;
  if (checks.hasUpper && checks.hasLower) score += 1;
  if (checks.hasNumber) score += 1;
  if (checks.hasSymbol || password.length >= 12) score += 1;

  let label: PasswordEvaluation['label'] = 'Sangat Lemah';
  if (score === 2) label = 'Lemah';
  else if (score === 3) label = 'Cukup';
  else if (score >= 4) label = 'Kuat';

  return { score, label, checks };
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/src/assets/images/') || trimmed.startsWith('/images/')) {
    return !trimmed.includes('..') && /\.(jpg|jpeg|png|webp|gif)$/i.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSlug(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
}

export function validateUserProfileInput(input: {
  name: string;
  phone?: string;
  bio?: string;
  department?: string;
  jobTitle?: string;
  avatarUrl?: string;
}): string | null {
  const name = input.name.trim();
  if (name.length < 2) return 'Nama lengkap minimal 2 karakter.';
  if (name.length > 80) return 'Nama lengkap maksimal 80 karakter.';
  if (input.phone && input.phone.trim().length > 32) return 'Nomor telepon terlalu panjang.';
  if (input.phone && input.phone.trim() && !/^[0-9+\-()\s]+$/.test(input.phone.trim())) {
    return 'Format nomor telepon hanya boleh berisi angka, spasi, +, -, dan tanda kurung.';
  }
  if (input.department && input.department.trim().length > 60) return 'Nama departemen maksimal 60 karakter.';
  if (input.jobTitle && input.jobTitle.trim().length > 80) return 'Jabatan maksimal 80 karakter.';
  if (input.bio && input.bio.trim().length > 320) return 'Bio maksimal 320 karakter.';
  if (input.avatarUrl && !isSafeImageUrl(input.avatarUrl)) {
    return 'URL avatar harus berupa tautan https/http yang valid atau gambar bawaan.';
  }
  return null;
}

export function formatRelativeTimeId(isoDate: string | null, nowMs: number = Date.now()): string {
  if (!isoDate) return 'Belum pernah masuk';
  const targetMs = Date.parse(isoDate);
  if (Number.isNaN(targetMs)) return '—';
  const diffSeconds = Math.floor((nowMs - targetMs) / 1000);
  if (diffSeconds < 60) return 'Baru saja';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays} hari lalu`;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(targetMs));
}

export function formatDateTimeId(isoDate: string | null): string {
  if (!isoDate) return '—';
  const targetMs = Date.parse(isoDate);
  if (Number.isNaN(targetMs)) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(targetMs));
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'K';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
