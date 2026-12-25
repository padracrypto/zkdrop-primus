'use client';
import { useState } from 'react';
import { formatEther, type Address } from 'viem';
import Stepper from '@/components/Stepper';
import { useIsConnecting } from '@/components/useWallet';
import type { Task } from '@/config/taskCatalog';
import { connectWallet, dropAbi, errorMessage, publicClient } from '@/lib/chain';
import { runProof, toContractAttestation, type Proof } from '@/lib/primus';

type Props = {
  task: Task;
  drop: { drop: Address; threshold: string; mintPrice: bigint };
  soldOut: boolean;
  onMinted: () => Promise<void>;
};

export default function LiveClaim({ task, drop, soldOut, onMinted }: Props) {
  const connecting = useIsConnecting();
  const [proof, setProof] = useState<{ account: Address; attestation: Proof } | null>(null);
  const [minted, setMinted] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
        task.requiresThreshold && task.rule
          ? [[{ field: task.rule.conditionField!, op: '>=', value: drop.threshold }]]
          : undefined;
      setProof({ account, attestation: await runProof(task, account, condition) });
      setStatus('Verified. Claim within 10 minutes.');
    });

  const mint = () =>
    act(async () => {
      const { wallet, account } = await connectWallet();
      if (account !== proof!.account) {
        setProof(null);
        throw new Error('Wallet changed. Verify again.');
      }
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
      setMinted(true);
      setStatus('Minted! The NFT is in your wallet.');
      await onMinted();
    });

  return (
    <section className="card claim">
      <div className="card-head">
        <h2>Claim</h2>
        <span className="price">{formatEther(drop.mintPrice)} BNB</span>
      </div>
      <Stepper steps={['Verify', 'Claim NFT']} current={minted ? 2 : proof ? 1 : 0} />
      <p className="muted">Requires the Primus browser extension. Claiming sends a real transaction on BSC.</p>
      {soldOut && !minted && <p className="notice">Sold out.</p>}
      {!minted && !soldOut && (
        <>
          {proof ? (
            <>
              <button className="wide" onClick={mint} disabled={busy || connecting}>
                {busy ? 'Working…' : `Claim NFT · ${formatEther(drop.mintPrice)} BNB`}
              </button>
              <button className="link" onClick={prove} disabled={busy || connecting}>Verify again</button>
            </>
          ) : (
            <button className="wide" onClick={prove} disabled={busy || connecting}>{busy ? 'Verifying…' : 'Verify'}</button>
          )}
        </>
      )}
      {status && <p role="status">{status}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {proof && (
        <details className="drawer">
          <summary>Proof details</summary>
          <p className="muted">May include data about your account.</p>
          <pre>{JSON.stringify(proof.attestation, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}
