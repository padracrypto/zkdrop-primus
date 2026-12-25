'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/Logo';
import WalletMenu from '@/components/WalletMenu';

export default function Header() {
  const path = usePathname();
  return (
    <header className="header">
      <div className="header-inner">
        <Link href="/" className="brand">
          <Logo />
        </Link>
        <nav>
          <Link href="/" aria-current={path === '/' ? 'page' : undefined}>Drops</Link>
          <Link href="/create" aria-current={path === '/create' ? 'page' : undefined}>Create drop</Link>
        </nav>
        <WalletMenu />
      </div>
    </header>
  );
}
