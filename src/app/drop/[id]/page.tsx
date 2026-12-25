'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { formatEther } from 'viem';
import ArtPicker from '@/components/ArtPicker';
import Artwork from '@/components/Artwork';
import CopyAddress from '@/components/CopyAddress';
import CopyLink from '@/components/CopyLink';
import { StatusBadge, Supply } from '@/components/DropSummary';
import FallbackDemo from '@/components/FallbackDemo';
import LiveClaim from '@/components/LiveClaim';
import { useWallet } from '@/components/useWallet';
import { findTask } from '@/config/taskCatalog';
import { publishArt } from '@/lib/artClient';
import { dropAbi, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { dropStatus } from '@/lib/drop';

async function loadDrop(id: bigint) {
  const info = await publicClient.readContract({ address: factoryAddress!, abi: factoryAbi, functionName: 'getDrop', args: [id] });
  const minted = await publicClient.readContract({ address: info.drop, abi: dropAbi, functionName: 'totalSupply' });
  return { ...info, minted };
}

/** Creator-only: add or replace artwork, including for drops made before uploads existed. */
function ManageArt({ id, drop, onSaved }: { id: string; drop: string; onSaved: () => void }) {
  const [image, setImage] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function save() {
    setBusy(true);
    setMessage('');
    const result = await publishArt(id, drop, image!);
    setBusy(false);
    setMessage(
      result.saved === 'server'
        ? 'Artwork published.'
        : `Not published: ${result.reason}${result.saved === 'local' ? ' A copy is saved in this browser only.' : ''}`,
    );
    onSaved();
  }

  return (
    <details className="drawer card">
      <summary>Manage artwork (creator)</summary>
      <ArtPicker onChange={setImage} disabled={busy} />
      <button className="wide" onClick={save} disabled={!image || busy}>{busy ? 'Saving…' : 'Sign and publish'}</button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}

export default function DropPage() {
  const { id } = useParams<{ id: string }>();
  const { account } = useWallet();
  const [drop, setDrop] = useState<Awaited<ReturnType<typeof loadDrop>> | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'overview' | 'chain'>('overview');
  const [artVersion, setArtVersion] = useState(0);

  const isDemo = id === 'demo';
  const valid = /^\d+$/.test(id);

  const refresh = useCallback(async () => setDrop(await loadDrop(BigInt(id))), [id]);
  useEffect(() => {
    if (valid && factoryAddress) refresh().catch(() => setError('Could not load this drop.'));
  }, [valid, refresh]);

  const back = <Link href="/" className="back">← All drops</Link>;

  if (isDemo) {
    return (
      <>
        {back}
        <div className="detail">
          <section className="hero-card">
            <Artwork name="Open demo" />
            <div className="hero-body">
              <StatusBadge status="demo" />
              <h1>Open demo</h1>
              <p className="muted">This page has no contract and no on-chain data.</p>
            </div>
          </section>
          <FallbackDemo task={findTask('OPEN_DEMO')!} />
        </div>
      </>
    );
  }
  if (!valid) return <>{back}<p className="notice notice-bad">Unknown drop.</p></>;
  if (!factoryAddress) return <>{back}<p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p></>;
  if (!drop) return <>{back}<p className={error ? 'notice notice-bad' : 'muted'}>{error || 'Loading…'}</p></>;

  const task = findTask(drop.taskId);
  const kind = dropStatus(drop);
  const name = drop.name || `Drop #${id}`;
  const gate = `${task?.label ?? 'Unknown task'}${task?.requiresThreshold ? ` ≥ ${drop.threshold}` : ''}`;

  return (
    <>
      {back}
      <div className="detail">
        <section className="hero-card">
          <Artwork address={drop.drop} name={name} version={artVersion} />
          <div className="hero-body">
            <div className="card-head">
              <StatusBadge status={kind} />
              <CopyLink path={`/drop/${id}`} />
            </div>
            <h1>{name}</h1>
            <Supply minted={drop.minted} max={drop.maxSupply} />
          </div>
        </section>

        <div className="stack">
          {kind === 'fallback' || kind === 'demo' ? (
            <FallbackDemo task={task!} />
          ) : kind === 'unverified' ? (
            <section className="card claim">
              <h2>Claim disabled</h2>
              <p className="notice notice-bad">This drop’s on-chain rule does not match this app’s catalog.</p>
            </section>
          ) : (
            <LiveClaim task={task!} drop={drop} soldOut={drop.minted >= drop.maxSupply} onMinted={refresh} />
          )}
          {account === drop.creator && <ManageArt id={id} drop={drop.drop} onSaved={() => setArtVersion((v) => v + 1)} />}
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'overview'} onClick={() => setTab('overview')}>Overview</button>
        <button role="tab" aria-selected={tab === 'chain'} onClick={() => setTab('chain')}>On-chain &amp; Contract</button>
      </div>
      <section className="card" role="tabpanel">
        {tab === 'overview' ? (
          <dl>
            <dt>Gating condition</dt>
            <dd>{gate}</dd>
            <dt>Mint price</dt>
            <dd>{formatEther(drop.mintPrice)} BNB</dd>
            <dt>Max supply</dt>
            <dd>{String(drop.maxSupply)}</dd>
            <dt>How to claim</dt>
            <dd>
              {kind === 'live'
                ? 'Verify with the Primus extension, then claim within 10 minutes. One NFT per wallet.'
                : kind === 'fallback' || kind === 'demo'
                  ? 'Demo only. Nobody can mint from this drop on-chain.'
                  : 'Claiming is disabled here because the rule cannot be checked.'}
            </dd>
          </dl>
        ) : (
          <>
            <CopyAddress label="Contract" address={drop.drop} />
            <CopyAddress label="Creator" address={drop.creator} />
            <CopyAddress label="Factory" address={factoryAddress} />
            <p className="small-text"><Link href={`/creator/${drop.creator}`}>All drops by this creator →</Link></p>
            <dl className="spaced">
              <dt>Rule hash</dt>
              <dd className="mono wrap">{drop.ruleHash}</dd>
              <dt>Explorer</dt>
              <dd><a href={`https://bscscan.com/address/${drop.drop}`} target="_blank" rel="noreferrer">View on BscScan ↗</a></dd>
            </dl>
          </>
        )}
      </section>
    </>
  );
}
