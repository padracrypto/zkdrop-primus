'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatEther, type Address } from 'viem';
import CopyAddress from '@/components/CopyAddress';
import { StatusBadge, Supply } from '@/components/DropSummary';
import FallbackDemo from '@/components/FallbackDemo';
import { useIsConnecting } from '@/components/useWallet';
import { findTask } from '@/config/taskCatalog';
import { connectWallet, dropAbi, errorMessage, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { dropStatus } from '@/lib/drop';
import { runProof, toContractAttestation, type Proof } from '@/lib/primus';

async function loadDrop(id: bigint) {
  const info = await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop', args: [id] });
  const minted = await publicClient.readContract({ address: info.drop, abi: dropAbi, functionName: 'totalSupply' });
  return { ...info, minted };
}

export default function DropPage() {
  const { id } = useParams<{ id: string }>();
  const connecting = useIsConnecting();
  const [drop, setDrop] = useState<Awaited<ReturnType<typeof loadDrop>> | null>(null);
  const [proof, setProof] = useState<{ account: Address; attestation: Proof } | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isDemo = id === 'demo';
  const valid = /^\d+$/.test(id);

  const refresh = useCallback(async () => setDrop(await loadDrop(BigInt(id))), [id]);
  useEffect(() => {
    if (valid && factoryAddress) refresh().catch(() => setError('Could not load this drop.'));
  }, [valid, refresh]);

  const back = <Link href="/" className="muted">← All drops</Link>;

  if (isDemo) {
    return (
      <div className="narrow">
        {back}
        <h1>Fallback demo</h1>
        <p className="muted">This page has no contract and no on-chain data.</p>
        <FallbackDemo task={findTask('GOOGLE_BUILDER')!} />
      </div>
    );
  }
  if (!valid) return <>{back}<p className="notice notice-bad">Unknown drop.</p></>;
  if (!factoryAddress) return <>{back}<p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p></>;
  if (!drop) return <>{back}<p className={error ? 'notice notice-bad' : 'muted'}>{error || 'Loading…'}</p></>;

  const task = findTask(drop.taskId);
  const kind = dropStatus(drop);
  const soldOut = drop.minted >= drop.maxSupply;

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setStatus('');
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const prove = () =>
    act(async () => {
      setProof(null);
      const { account } = await connectWallet();
      setStatus('Generating proof…');
      const condition =
        task!.requiresThreshold && task!.rule
          ? [[{ field: task!.rule.conditionField!, op: '>=', value: drop.threshold }]]
          : undefined;
      setProof({ account, attestation: await runProof(task!, account, condition) });
      setStatus('Proof ready. Mint within 10 minutes.');
    });

  const mint = () =>
    act(async () => {
      const { wallet, account } = await connectWallet();
      if (account !== proof!.account) throw new Error('Wallet changed. Generate a new proof.');
      const { request } = await publicClient.simulateContract({
        account,
        address: drop.drop,
        abi: dropAbi,
        functionName: 'mint',
        args: [toContractAttestation(proof!.attestation)],
        value: drop.mintPrice,
      });
      setStatus('Confirm in your wallet…');
      const receipt = await publicClient.waitForTransactionReceipt({ hash: await wallet.writeContract(request) });
      if (receipt.status !== 'success') throw new Error('Mint reverted');
      setProof(null);
      setStatus('Minted!');
      await refresh();
    });

  return (
    <>
      {back}
      <div className="title-row">
        <h1>{drop.name || `Drop #${id}`}</h1>
        <StatusBadge status={kind} />
      </div>
      <div className="detail">
        <section className="card">
          <h2>On-chain data</h2>
          <dl>
            <dt>Gating task</dt>
            <dd>
              {task?.label ?? 'Unknown task'}
              {task?.requiresThreshold && ` ≥ ${drop.threshold}`}
            </dd>
            <dt>Mint price</dt>
            <dd>{formatEther(drop.mintPrice)} BNB</dd>
            <dt>Rule hash</dt>
            <dd className="mono wrap">{drop.ruleHash}</dd>
          </dl>
          <Supply minted={drop.minted} max={drop.maxSupply} />
          <CopyAddress label="Contract" address={drop.drop} />
          <CopyAddress label="Creator" address={drop.creator} />
        </section>

        {kind === 'fallback' ? (
          <FallbackDemo task={task!} />
        ) : kind === 'unverified' ? (
          <section className="card">
            <h2>Minting disabled</h2>
            <p className="notice notice-bad">This drop’s on-chain rule does not match this app’s catalog.</p>
          </section>
        ) : (
          <section className="card">
            <h2>Mint</h2>
            <p className="muted">Sends a real transaction on BSC. Requires the Primus browser extension.</p>
            <div className="actions">
              <button onClick={prove} disabled={busy || connecting || soldOut}>1. Prove</button>
              <button onClick={mint} disabled={busy || connecting || soldOut || !proof}>2. Mint</button>
            </div>
            {soldOut && <p>Sold out.</p>}
            {status && <p role="status">{status}</p>}
            {error && <p className="error" role="alert">{error}</p>}
          </section>
        )}
      </div>
    </>
  );
}
