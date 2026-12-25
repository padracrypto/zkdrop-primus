'use client';
import { useParams } from 'next/navigation';
import { getAddress, isAddress } from 'viem';
import CreatorDrops from '@/components/CreatorDrops';

export default function CreatorPage() {
  const { address } = useParams<{ address: string }>();
  if (!isAddress(address, { strict: false })) return <p className="notice notice-bad">Unknown creator address.</p>;
  return <CreatorDrops creator={getAddress(address)} />;
}
