'use client';
import { useState } from 'react';
import CreatorDrops from '@/components/CreatorDrops';
import { useWallet } from '@/components/useWallet';
import { errorMessage } from '@/lib/chain';

export default function MyDrops() {
  const { account, connecting, connect } = useWallet();
  const [error, setError] = useState('');

  if (account) return <CreatorDrops creator={account} />;
  return (
    <>
      <h1>My drops</h1>
      <p className="lead">Connect your wallet to see the drops you created.</p>
      <button type="button" onClick={() => connect().catch((e) => setError(errorMessage(e)))} disabled={connecting}>
        {connecting ? 'Check wallet…' : 'Connect wallet'}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  );
}
