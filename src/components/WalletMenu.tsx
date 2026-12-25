'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { bsc } from 'viem/chains';
import { useWallet } from '@/components/useWallet';
import { disconnectWallet, errorMessage } from '@/lib/chain';
import { shortAddress } from '@/lib/drop';

export default function WalletMenu() {
  const { account, chainId, connecting, connect } = useWallet();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState('');
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const path = usePathname();
  const wrongChain = chainId !== null && chainId !== bsc.id;

  useEffect(() => setOpen(false), [path, account]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function onConnect() {
    setError('');
    try {
      await connect();
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(account!);
      setCopied('Copied');
    } catch {
      setCopied('Copy failed');
    }
    setTimeout(() => setCopied(''), 1500);
  }

  return (
    <div className="wallet" ref={root}>
      {account ? (
        <button
          ref={trigger}
          type="button"
          className={`wallet-pill ${wrongChain ? 'wrong' : ''}`}
          aria-expanded={open}
          aria-controls="wallet-menu"
          onClick={() => setOpen(!open)}
        >
          <span className="dot" aria-hidden />
          <span className="mono">{shortAddress(account)}</span>
          {wrongChain && <span className="sr-only">, wrong network</span>}
          <span aria-hidden>▾</span>
        </button>
      ) : (
        <button type="button" onClick={onConnect} disabled={connecting}>
          {connecting ? 'Check wallet…' : 'Connect wallet'}
        </button>
      )}
      {account && open && (
        <div className="wallet-menu" id="wallet-menu">
          <div className={`wallet-status ${wrongChain ? 'wrong' : ''}`}>
            <span className="dot" aria-hidden />
            {wrongChain ? `Wrong network (chain ${chainId})` : 'BNB Smart Chain · 56'}
          </div>
          {wrongChain && (
            <button type="button" onClick={onConnect} disabled={connecting}>
              {connecting ? 'Check wallet…' : 'Switch to BSC 56'}
            </button>
          )}
          <Link href="/my-drops" className="menu-item">My drops</Link>
          <button type="button" className="menu-item" onClick={copy}>{copied || 'Copy address'}</button>
          <a className="menu-item" href={`https://bscscan.com/address/${account}`} target="_blank" rel="noreferrer">
            View on BscScan ↗
          </a>
          <button type="button" className="menu-item danger" onClick={disconnectWallet}>Disconnect</button>
        </div>
      )}
      {error && <p className="wallet-error error" role="alert">{error}</p>}
    </div>
  );
}
