'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { formatEther } from 'viem';
import Artwork from '@/components/Artwork';
import CopyLink from '@/components/CopyLink';
import { StatusBadge, Supply } from '@/components/DropSummary';
import { useIsConnecting } from '@/components/useWallet';
import { findTask } from '@/config/taskCatalog';
import { factoryAddress } from '@/lib/chain';
import { dropStatus, shortAddress } from '@/lib/drop';
import type { Row } from '@/lib/dropList';
import { publishListing } from '@/lib/listingClient';

const PAGE = 20;

type Props = {
  rows: Row[] | null;
  error: string;
  missing: number;
  listingFailed: boolean;
  empty: string;
  isUnlisted: (drop: string) => boolean;
  /** Set only when the viewer created these drops: adds the show/hide control. */
  onListed?: (drop: string, listed: boolean) => void;
};

function ListingToggle({ row, unlisted, onListed }: { row: Row; unlisted: boolean; onListed: NonNullable<Props['onListed']> }) {
  const connecting = useIsConnecting();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function toggle() {
    setBusy(true);
    setError('');
    const result = await publishListing(String(row.id), row.drop, unlisted);
    setBusy(false);
    if (result.ok) onListed(row.drop, unlisted);
    else setError(result.reason);
  }

  return (
    <>
      <button type="button" className="ghost small" onClick={toggle} disabled={busy || connecting}>
        {busy ? 'Sign in wallet…' : unlisted ? 'List on Drops' : 'Hide from Drops'}
      </button>
      {error && <p className="error small-text" role="alert">{error}</p>}
    </>
  );
}

export default function DropGrid({ rows, error, missing, listingFailed, empty, isUnlisted, onListed }: Props) {
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => setLimit(PAGE), [empty]); // a new view starts from the top

  if (!factoryAddress) return <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>;
  if (error) return <p className="notice notice-bad" role="alert">{error}</p>;
  if (!rows) {
    return (
      <ul className="drops" aria-label="Loading drops">
        {[0, 1, 2].map((i) => <li key={i} className="drop-card skeleton" />)}
      </ul>
    );
  }

  return (
    <>
      {missing > 0 && <p className="notice" role="status">{missing} drop(s) could not be loaded. Reload to retry.</p>}
      {listingFailed && (
        <p className="notice" role="status">Listing preferences are unavailable, so unlisted drops may be showing.</p>
      )}
      {rows.length === 0 && <p className="card muted spaced-top">{empty}</p>}
      <ul className="drops">
        {rows.slice(0, limit).map((d) => {
          const name = d.name || `Drop #${d.id}`;
          const unlisted = isUnlisted(d.drop);
          return (
            <li key={d.id} className="drop-card">
              <Link href={`/drop/${d.id}`} className="drop-art" tabIndex={-1} aria-hidden>
                <Artwork address={d.drop} name={name} />
              </Link>
              <StatusBadge status={dropStatus(d)} />
              <div className="drop-body">
                <h3><Link href={`/drop/${d.id}`}>{name}</Link></h3>
                <div className="drop-meta">
                  <span>{findTask(d.taskId)?.label ?? 'Unknown task'}</span>
                  <span className="price">{formatEther(d.mintPrice)} BNB</span>
                </div>
                <Supply minted={d.minted} max={d.maxSupply} />
                <p className="muted small-text">
                  #{d.id} · by{' '}
                  <Link href={`/creator/${d.creator}`} className="mono" title={d.creator}>{shortAddress(d.creator)}</Link> ·{' '}
                  <a href={`https://bscscan.com/address/${d.drop}`} target="_blank" rel="noreferrer" title={d.drop}>
                    Contract ↗
                  </a>
                  {unlisted && ' · Unlisted'}
                </p>
                <div className="drop-actions">
                  <Link href={`/drop/${d.id}`} className="button">Open</Link>
                  <CopyLink path={`/drop/${d.id}`} />
                </div>
                {onListed && <ListingToggle row={d} unlisted={unlisted} onListed={onListed} />}
              </div>
            </li>
          );
        })}
      </ul>
      {rows.length > limit && (
        <button type="button" className="ghost wide" onClick={() => setLimit(limit + PAGE)}>Show more</button>
      )}
    </>
  );
}
