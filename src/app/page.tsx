'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatEther } from 'viem';
import { factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { findTask } from '@/config/taskCatalog';

type Row = { id: number; name: string; taskId: string; mintPrice: bigint; maxSupply: bigint };
const PAGE = 20;

export default function Home() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!factoryAddress) return;
    const address = factoryAddress;
    (async () => {
      const count = Number(await publicClient.readContract({ address, abi: factoryAbi, functionName: 'dropCount' }));
      // Newest first. Drop creation is permissionless, so names are untrusted.
      const ids = Array.from({ length: Math.min(count, PAGE) }, (_, i) => count - 1 - i);
      setRows(
        await Promise.all(
          ids.map(async (id) => ({
            id,
            ...(await publicClient.readContract({ address, abi: factoryAbi, functionName: 'getDrop', args: [BigInt(id)] })),
          })),
        ),
      );
    })().catch((e) => setError(e.shortMessage ?? e.message));
  }, []);

  return (
    <>
      <h1>Drops</h1>
      <p className="note">Anyone can create a drop. Check the creator before paying.</p>
      {!factoryAddress && <p className="error">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
      {error && <p className="error">{error}</p>}
      {factoryAddress && !rows && !error && <p>Loading…</p>}
      {rows?.length === 0 && <p>No drops yet.</p>}
      <ul>
        {rows?.map((d) => (
          <li key={d.id}>
            <Link href={`/drop/${d.id}`}>{d.name || `Drop #${d.id}`}</Link>{' '}
            <span className="note">
              {findTask(d.taskId)?.label ?? 'Unknown task'} · {formatEther(d.mintPrice)} BNB · supply {d.maxSupply.toString()}
            </span>
          </li>
        ))}
      </ul>
      <p>
        <Link href="/drop/demo">Try the fallback demo →</Link>
      </p>
    </>
  );
}
