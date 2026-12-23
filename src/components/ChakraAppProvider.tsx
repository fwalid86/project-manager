'use client';

import { useState, type ReactNode } from 'react';
import { useServerInsertedHTML } from 'next/navigation';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { ChakraProvider } from '@chakra-ui/react';
import { karsaSystem } from '../theme/system';

export function ChakraAppProvider({ children }: { children: ReactNode }) {
  const [{ cache, flush }] = useState(() => {
    const emotionCache = createCache({ key: 'chakra' });
    emotionCache.compat = true;
    const isServer = typeof window === 'undefined';
    let inserted: Array<{ name: string; isGlobal: boolean }> = [];

    if (isServer) {
      const prevInsert = emotionCache.insert;
      emotionCache.insert = (...args) => {
        const [selector, serialized] = args;
        if (emotionCache.inserted[serialized.name] === undefined) {
          inserted.push({
            name: serialized.name,
            isGlobal: !selector,
          });
        }
        return prevInsert(...args);
      };
    }

    const flush = () => {
      const prevInserted = inserted;
      inserted = [];
      return prevInserted;
    };
    return { cache: emotionCache, flush };
  });

  useServerInsertedHTML(() => {
    const entries = flush();
    if (entries.length === 0) return null;

    let styles = '';
    let dataEmotionAttribute = cache.key;
    const globals: Array<{ name: string; style: string }> = [];

    for (const { name, isGlobal } of entries) {
      const style = cache.inserted[name];
      if (typeof style === 'string' && style.length > 0) {
        if (isGlobal) {
          globals.push({ name, style });
        } else {
          styles += style;
          dataEmotionAttribute += ` ${name}`;
        }
      }
    }

    return (
      <>
        {globals.map(({ name, style }) => (
          <style
            key={name}
            data-emotion={`${cache.key}-global ${name}`}
            dangerouslySetInnerHTML={{ __html: style }}
          />
        ))}
        {styles && (
          <style
            data-emotion={dataEmotionAttribute}
            dangerouslySetInnerHTML={{ __html: styles }}
          />
        )}
      </>
    );
  });

  return (
    <CacheProvider value={cache}>
      <ChakraProvider value={karsaSystem}>{children}</ChakraProvider>
    </CacheProvider>
  );
}
