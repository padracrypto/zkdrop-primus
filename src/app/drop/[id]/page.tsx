'use client';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatEther, type Address } from 'viem';
import FallbackDemo from '@/components/FallbackDemo';
import { findTask } from '@/config/taskCatalog';
import { connectWallet, dropAbi, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { runProof, toContractAttestation, type Proof } from '@/lib/primus';
import { ruleHashFor } from '@/lib/rule';

async function loadDrop(id: bigint) {
  const info = await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop', args: [id] });
  const minted = await publicClient.readContract({ address: info.drop, abi: dropAbi, functionName: 'totalSupply' });
  return { ...info, minted };
}

export default function DropPage() {
  const { id } = useParams<{ id: string }>();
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

  if (isDemo) return <><h1>Fallback demo</h1><FallbackDemo task={findTask('GOOGLE_BUILDER')!} /></>;
  if (!valid) return <p className="error">Unknown drop.</p>;
  if (!factoryAddress) return <p className="error">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>;
  if (!drop) return <p className={error ? 'error' : ''}>{error || 'Loading…'}</p>;

  const task = findTask(drop.taskId);
  // The creator controls the displayed metadata, so check it against the enforced hash.
  const matches = !!task && ruleHashFor(task, drop.threshold)?.ruleHash === drop.ruleHash;
  const soldOut = drop.minted >= drop.maxSupply;

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      const x = e as { shortMessage?: string; message?: string };
      setStatus('');
      setError(x.shortMessage ?? x.message ?? JSON.stringify(e));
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
      <h1>{drop.name}</h1>
      <p>
        {task?.label ?? 'Unknown task'}
        {task?.requiresThreshold && ` ≥ ${drop.threshold}`} · {formatEther(drop.mintPrice)} BNB ·{' '}
        {drop.minted.toString()}/{drop.maxSupply.toString()} minted
      </p>
      <p className="note">Contract {drop.drop}<br />Creator {drop.creator}</p>

      {task?.mode === 'fallback' ? (
        <FallbackDemo task={task} />
      ) : !task || !matches ? (
        <p className="error">This drop’s on-chain rule does not match this app’s catalog. Minting is disabled here.</p>
      ) : (
        <>
          <p className="note">Requires the Primus browser extension.</p>
          <button onClick={prove} disabled={busy || soldOut}>1. Prove</button>
          <button onClick={mint} disabled={busy || soldOut || !proof}>2. Mint</button>
          {soldOut && <p>Sold out.</p>}
          {status && <p>{status}</p>}
          {error && <p className="error">{error}</p>}
        </>
      )}
    </>
  );
}
