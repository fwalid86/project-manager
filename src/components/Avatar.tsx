'use client';

import { Avatar as ChakraAvatar, type BoxProps } from '@chakra-ui/react';
import { getInitials } from '../lib/validation';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  boxSize?: BoxProps['boxSize'];
  ring?: boolean;
}

const SIZE_MAP: Record<NonNullable<AvatarProps['size']>, { dim: string; fontSize: string }> = {
  xs: { dim: '28px', fontSize: '11px' },
  sm: { dim: '32px', fontSize: '12px' },
  md: { dim: '40px', fontSize: '14px' },
  lg: { dim: '48px', fontSize: '16px' },
  xl: { dim: '80px', fontSize: '20px' },
};

const TONE_PALETTE = [
  { bg: { base: '#E2E8F0', _dark: '#334155' }, color: { base: '#334155', _dark: '#F1F5F9' } },
  { bg: { base: '#DBEAFE', _dark: '#172554' }, color: { base: '#1E40AF', _dark: '#BFDBFE' } },
  { bg: { base: '#E7E5E4', _dark: '#44403C' }, color: { base: '#44403C', _dark: '#F5F5F4' } },
  { bg: { base: '#E4E4E7', _dark: '#3F3F46' }, color: { base: '#3F3F46', _dark: '#F4F4F5' } },
];

function pickTone(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % TONE_PALETTE.length;
  }
  return TONE_PALETTE[Math.abs(hash)];
}

export function Avatar({ name, src, size = 'md', boxSize, ring = false }: AvatarProps) {
  const validSrc = src && src.trim() ? src.trim() : undefined;
  const dims = SIZE_MAP[size];
  const tone = pickTone(name);

  return (
    <ChakraAvatar.Root
      w={boxSize || dims.dim}
      h={boxSize || dims.dim}
      flexShrink={0}
      borderRadius="full"
      borderWidth={ring ? '2px' : '1px'}
      borderColor={ring ? 'bg.surface' : 'border.default'}
      bg={tone.bg}
      color={tone.color}
      overflow="hidden"
    >
      <ChakraAvatar.Fallback
        fontSize={boxSize === '20px' ? '10px' : dims.fontSize}
        fontWeight="semibold"
        letterSpacing="tight"
        userSelect="none"
        aria-label={`Inisial ${name}`}
      >
        {getInitials(name)}
      </ChakraAvatar.Fallback>
      {validSrc && (
        <ChakraAvatar.Image
          src={validSrc}
          alt={`Foto profil ${name}`}
          referrerPolicy="no-referrer"
          objectFit="cover"
        />
      )}
    </ChakraAvatar.Root>
  );
}
