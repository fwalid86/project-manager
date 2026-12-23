'use client';

import type { ReactNode } from 'react';
import { ChakraProvider } from '@chakra-ui/react';
import { karsaSystem } from '../theme/system';

export function ChakraAppProvider({ children }: { children: ReactNode }) {
  return <ChakraProvider value={karsaSystem}>{children}</ChakraProvider>;
}
