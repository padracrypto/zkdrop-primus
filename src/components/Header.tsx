'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { bsc } from 'viem/chains';
import { useWallet } from '@/components/useWallet';
import { errorMessage } from '@/lib/chain';
import { shortAddress } from '@/lib/drop';

export default function Header() {
  const { account, chainId, connecting, connect } = useWallet();
  const [error, setError] = useState('');
  const path = usePathname();
  const wrongChain = chainId !== null && chainId !== bsc.id;

  async function onConnect() {
    setError('');
    try {
      await connect();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  return (
    <header className="header">
      <div className="header-inner">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden>zk</span>zkDrop
        </Link>
        <nav>
          <Link href="/" aria-current={path === '/' ? 'page' : undefined}>Drops</Link>
          <Link href="/create" aria-current={path === '/create' ? 'page' : undefined}>Create drop</Link>
        </nav>
        <div className="wallet">
          {chainId !== null && (
            <span className={`chip ${wrongChain ? 'chip-bad' : 'chip-ok'}`}>
              {wrongChain ? `Wrong network (${chainId})` : 'BSC · 56'}
            </span>
          )}
          {account && !wrongChain ? (
            <span className="chip mono" title={account}>{shortAddress(account)}</span>
          ) : (
            <button type="button" onClick={onConnect} disabled={connecting}>
              {connecting ? 'Check wallet…' : wrongChain ? 'Switch to BSC' : 'Connect wallet'}
            </button>
          )}
        </div>
      </div>
      {error && <p className="header-error error" role="alert">{error}</p>}
    </header>
  );
}
