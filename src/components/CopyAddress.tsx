'use client';
import { useState } from 'react';
import { shortAddress } from '@/lib/drop';

export default function CopyAddress({ label, address }: { label: string; address: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(address);
      setState('copied');
    } catch {
      setState('failed');
    }
    setTimeout(() => setState('idle'), 1500);
  }

  return (
    <div className="address">
      <span className="muted">{label}</span>
      <a className="mono" href={`https://bscscan.com/address/${address}`} target="_blank" rel="noreferrer" title={address}>
        {shortAddress(address)}
      </a>
      <button type="button" className="ghost small" onClick={copy} aria-label={`Copy ${label.toLowerCase()} address`}>
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : 'Copy'}
      </button>
    </div>
  );
}
