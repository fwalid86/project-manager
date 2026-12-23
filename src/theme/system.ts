import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react';

const customConfig = defineConfig({
  globalCss: {
    html: {
      fontFamily: 'body',
    },
    body: {
      bg: 'bg.canvas',
      color: 'fg.default',
      overflowX: 'hidden',
    },
    'button, a, select, input, textarea': {
      _focusVisible: {
        outline: '2px solid',
        outlineColor: 'blue.600',
        outlineOffset: '2px',
      },
    },
  },
  theme: {
    tokens: {
      fonts: {
        heading: { value: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif' },
        body: { value: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif' },
        mono: { value: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace' },
      },
    },
    semanticTokens: {
      colors: {
        'bg.canvas': {
          value: { base: '#F8FAFC', _dark: '#0B1120' },
        },
        'bg.surface': {
          value: { base: '#FFFFFF', _dark: '#0F172A' },
        },
        'bg.input': {
          value: { base: '#FFFFFF', _dark: '#020617' },
        },
        'bg.subtle': {
          value: { base: '#F1F5F9', _dark: '#1E293B' },
        },
        'bg.segment': {
          value: { base: 'rgba(226, 232, 240, 0.75)', _dark: '#1E293B' },
        },
        'bg.hover': {
          value: { base: '#F8FAFC', _dark: 'rgba(30, 41, 59, 0.55)' },
        },
        'bg.header': {
          value: { base: 'rgba(255, 255, 255, 0.95)', _dark: 'rgba(15, 23, 42, 0.95)' },
        },
        'bg.footer': {
          value: { base: 'rgba(248, 250, 252, 0.75)', _dark: 'rgba(30, 41, 59, 0.35)' },
        },
        'border.default': {
          value: { base: '#E2E8F0', _dark: '#1E293B' },
        },
        'border.input': {
          value: { base: '#CBD5E1', _dark: '#334155' },
        },
        'border.row': {
          value: { base: '#F1F5F9', _dark: 'rgba(30, 41, 59, 0.8)' },
        },
        'fg.default': {
          value: { base: '#0F172A', _dark: '#F1F5F9' },
        },
        'fg.secondary': {
          value: { base: '#475569', _dark: '#CBD5E1' },
        },
        'fg.muted': {
          value: { base: '#64748B', _dark: '#94A3B8' },
        },
        'fg.subtle': {
          value: { base: '#94A3B8', _dark: '#64748B' },
        },
        'action.primary': {
          value: { base: '#0F172A', _dark: '#2563EB' },
        },
        'action.primaryHover': {
          value: { base: '#1E293B', _dark: '#3B82F6' },
        },
        'action.primaryFg': {
          value: { base: '#FFFFFF', _dark: '#FFFFFF' },
        },
        'accent.link': {
          value: { base: '#1D4ED8', _dark: '#60A5FA' },
        },
        'accent.softBg': {
          value: { base: 'rgba(239, 246, 255, 0.85)', _dark: 'rgba(23, 37, 84, 0.4)' },
        },
        'accent.softFg': {
          value: { base: '#1E40AF', _dark: '#93C5FD' },
        },
        'status.active': {
          value: { base: '#047857', _dark: '#34D399' },
        },
        'status.warning': {
          value: { base: '#B45309', _dark: '#FBBF24' },
        },
        'status.danger': {
          value: { base: '#B91C1C', _dark: '#F87171' },
        },
        'status.dangerBg': {
          value: { base: '#FEF2F2', _dark: 'rgba(69, 10, 10, 0.5)' },
        },
        'status.dangerBorder': {
          value: { base: '#FECACA', _dark: 'rgba(127, 29, 29, 0.6)' },
        },
        'status.successBg': {
          value: { base: '#ECFDF5', _dark: 'rgba(6, 78, 59, 0.35)' },
        },
        'status.successBorder': {
          value: { base: '#A7F3D0', _dark: 'rgba(6, 95, 70, 0.6)' },
        },
        'status.info': {
          value: { base: '#475569', _dark: '#94A3B8' },
        },
        'status.progress': {
          value: { base: '#1D4ED8', _dark: '#60A5FA' },
        },
      },
    },
  },
});

export const karsaSystem = createSystem(defaultConfig, customConfig);
