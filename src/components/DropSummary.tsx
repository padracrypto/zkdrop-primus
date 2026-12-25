import type { DropStatus } from '@/lib/drop';

const LABELS: Record<DropStatus, string> = { live: 'LIVE GATED', demo: 'OPEN DEMO', fallback: 'FALLBACK DEMO', unverified: 'UNVERIFIED' };

export function StatusBadge({ status }: { status: DropStatus }) {
  return <span className={`badge badge-${status}`}>{LABELS[status]}</span>;
}

export function Supply({ minted, max }: { minted: bigint | null; max: bigint }) {
  const percent = minted === null || max === 0n ? 0 : Number((minted * 100n) / max);
  return (
    <div className="supply">
      <div className="supply-label">
        <span>{minted === null ? 'Claim count unavailable' : minted >= max ? 'Sold out' : 'Claimed'}</span>
        <span className="mono">{minted === null ? `${max} max` : `${minted} / ${max}`}</span>
      </div>
      <div className="bar" aria-hidden><div style={{ width: `${percent}%` }} /></div>
    </div>
  );
}
