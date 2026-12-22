import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata = { title: 'zkDrop', description: 'zkTLS-gated NFT launchpad on BNB Smart Chain' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav>
          <Link href="/">zkDrop</Link>
          <Link href="/create">Create drop</Link>
        </nav>
        <main>{children}</main>
      </body>
    </html>
  );
}
