import type { Address, Hex } from 'viem';
import { dropAbi, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';

export type Drop = {
  id: number;
  drop: Address;
  creator: Address;
  name: string;
  taskId: string;
  threshold: string;
  ruleHash: Hex;
  mintPrice: bigint;
  maxSupply: bigint;
};
export type Row = Drop & { minted: bigint | null };

const CHUNK = 50;
const SUPPLY_TTL_MS = 15_000;

// Drop metadata never changes on-chain, so it is read once per page session.
const infos = new Map<number, Drop>();
const supplies = new Map<number, { value: bigint; at: number }>();
let lastCount: number | null = null;

const chunks = <T>(items: T[]) =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, i) => items.slice(i * CHUNK, (i + 1) * CHUNK));

async function readCount() {
  try {
    lastCount = Number(await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'dropCount' }));
  } catch (e) {
    if (lastCount === null) throw e;
  }
  return lastCount;
}

/** Every drop the factory has made, newest first. `missing` counts reads that failed. */
export async function loadDrops() {
  const count = await readCount();
  const wanted = Array.from({ length: count }, (_, i) => count - 1 - i).filter((id) => !infos.has(id));
  for (const ids of chunks(wanted)) {
    try {
      const results = await publicClient.multicall({
        batchSize: 0, // already chunked here
        contracts: ids.map((id) => ({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop' as const, args: [BigInt(id)] as const })),
      });
      results.forEach((r, i) => {
        if (r.status === 'success') infos.set(ids[i], { id: ids[i], ...r.result });
      });
    } catch {} // counted as missing below, and retried on the next load
  }
  const drops = [...infos.values()].sort((a, b) => b.id - a.id);
  if (count > 0 && drops.length === 0) throw new Error('Could not load drops from BNB Smart Chain. Try again.');
  return { drops, missing: count - drops.length };
}

/** Adds claim counts. A failed read keeps the last known value, or null if there is none. */
export async function withSupply(drops: Drop[]): Promise<Row[]> {
  const stale = drops.filter((d) => !(Date.now() - (supplies.get(d.id)?.at ?? 0) < SUPPLY_TTL_MS));
  for (const batch of chunks(stale)) {
    try {
      const results = await publicClient.multicall({
        batchSize: 0,
        contracts: batch.map((d) => ({ address: d.drop, abi: dropAbi, functionName: 'totalSupply' as const })),
      });
      results.forEach((r, i) => {
        if (r.status === 'success') supplies.set(batch[i].id, { value: r.result, at: Date.now() });
      });
    } catch {}
  }
  return drops.map((d) => ({ ...d, minted: supplies.get(d.id)?.value ?? null }));
}

/** Most claimed first, then newest. Unknown counts go last. */
export function byClaims(a: Row, b: Row) {
  const x = a.minted ?? -1n;
  const y = b.minted ?? -1n;
  return x === y ? b.id - a.id : x > y ? -1 : 1;
}
