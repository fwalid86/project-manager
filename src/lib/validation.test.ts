import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  formatRelativeTimeId,
  getInitials,
  isSafeImageUrl,
  isValidEmail,
  isValidPassword,
  normalizeEmail,
  sanitizeSlug,
  validateUserProfileInput,
} from './validation';

test('normalizeEmail and isValidEmail validate email addresses properly', () => {
  assert.equal(normalizeEmail('  Budi@Karsa.id '), 'budi@karsa.id');
  assert.equal(isValidEmail('budi@karsa.id'), true);
  assert.equal(isValidEmail('invalid-email'), false);
  assert.equal(isValidEmail('a@b'), false);
});

test('isValidPassword and evaluatePasswordStrength score passwords accurately', () => {
  assert.equal(isValidPassword('1234567'), false);
  assert.equal(isValidPassword('12345678'), true);

  const weak = evaluatePasswordStrength('abc');
  assert.equal(weak.label, 'Sangat Lemah');
  assert.equal(weak.checks.minLength, false);

  const strong = evaluatePasswordStrength('Karsa!2026Aman');
  assert.equal(strong.label, 'Kuat');
  assert.equal(strong.checks.hasUpper, true);
  assert.equal(strong.checks.hasNumber, true);
  assert.equal(strong.checks.hasSymbol, true);
});

test('isSafeImageUrl blocks javascript and data URIs while allowing local assets and https', () => {
  assert.equal(isSafeImageUrl(''), true);
  assert.equal(isSafeImageUrl('/src/assets/images/avatar_indonesian_admin_123.jpg'), true);
  assert.equal(isSafeImageUrl('/src/assets/images/../secrets.jpg'), false);
  assert.equal(isSafeImageUrl('https://example.com/photo.png'), true);
  assert.equal(isSafeImageUrl('javascript:alert(1)'), false);
  assert.equal(isSafeImageUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('sanitizeSlug creates safe kebab-case slugs', () => {
  assert.equal(sanitizeSlug('Tim Keuangan & Audit!'), 'tim-keuangan-audit');
  assert.equal(sanitizeSlug('  Super_Admin 2  '), 'super-admin-2');
});

test('validateUserProfileInput checks required fields and safe avatar URL', () => {
  assert.equal(
    validateUserProfileInput({
      name: 'Raka Pratama',
      phone: '+62 812-3456-7890',
      department: 'Operasional',
      jobTitle: 'Manajer Operasional',
      bio: 'Mengelola efisiensi tim.',
      avatarUrl: '/src/assets/images/avatar_indonesian_admin_123.jpg',
    }),
    null,
  );
  assert.match(validateUserProfileInput({ name: 'A' }) || '', /minimal 2 karakter/);
  assert.match(validateUserProfileInput({ name: 'Raka', phone: 'abc123' }) || '', /nomor telepon/);
  assert.match(
    validateUserProfileInput({ name: 'Raka', avatarUrl: 'javascript:void(0)' }) || '',
    /URL avatar/,
  );
});

test('formatRelativeTimeId and getInitials produce clean Indonesian output', () => {
  const now = Date.parse('2026-12-23T12:00:00.000Z');
  assert.equal(formatRelativeTimeId(null, now), 'Belum pernah masuk');
  assert.equal(formatRelativeTimeId('2026-12-23T11:59:30.000Z', now), 'Baru saja');
  assert.equal(formatRelativeTimeId('2026-12-23T11:45:00.000Z', now), '15 menit lalu');
  assert.equal(formatRelativeTimeId('2026-12-23T09:00:00.000Z', now), '3 jam lalu');
  assert.equal(formatRelativeTimeId('2026-12-20T12:00:00.000Z', now), '3 hari lalu');
  assert.equal(getInitials('Siti Rahma'), 'SR');
  assert.equal(getInitials('Andi'), 'AN');
});
