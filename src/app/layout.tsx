import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ChakraAppProvider } from '../components/ChakraAppProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Karsa — Dashboard & Manajemen Pengguna',
  description:
    'Dashboard manajemen operasional lengkap dengan sistem autentikasi, manajemen pengguna berbasis peran (RBAC), halaman akun & profil, serta persistensi SQLite.',
  openGraph: {
    title: 'Karsa — Dashboard & Manajemen Pengguna',
    description:
      'Dashboard manajemen operasional lengkap dengan sistem autentikasi, manajemen pengguna berbasis peran (RBAC), halaman akun & profil, serta persistensi SQLite.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <ChakraAppProvider>{children}</ChakraAppProvider>
      </body>
    </html>
  );
}
