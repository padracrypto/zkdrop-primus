'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { parseEther, parseEventLogs, type Address, type Hex } from 'viem';
import ArtPicker from '@/components/ArtPicker';
import Calibration from '@/components/Calibration';
import CopyLink from '@/components/CopyLink';
import { StatusBadge } from '@/components/DropSummary';
import { useIsConnecting } from '@/components/useWallet';
import { TASKS, findTask, type Task, type TaskKey } from '@/config/taskCatalog';
import type { ArtStorage } from '@/lib/art';
import { publishArt, type PublishResult } from '@/lib/artClient';
import { connectWallet, errorMessage, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { publishListing, type ListingResult } from '@/lib/listingClient';
import { isValidThreshold, ruleHashFor } from '@/lib/rule';

const isUncalibrated = (t: Task) => t.mode === 'live' && !t.rule;
const isBlocked = (t: Task) => isUncalibrated(t) && !!t.blockedBy;
const UNCALIBRATED_TASKS = TASKS.filter(isUncalibrated);
// Blocked options go last.
const OPTIONS = [...TASKS].sort((a, b) => Number(isBlocked(a)) - Number(isBlocked(b)));
const DEFAULT_TASK = OPTIONS.find((t) => !isUncalibrated(t))!;

const STORAGE_LABELS = {
  blob: 'Cloud artwork storage active',
  disk: 'Cloud storage inactive: saved on this server’s disk',
  none: 'Cloud storage inactive: artwork stays in this browser',
  unknown: 'Artwork storage status unavailable',
  checking: 'Checking artwork storage…',
};

type Created = { id: string; drop: Address; name: string; mode: Task['mode']; image: Blob; preview: string; art: PublishResult | null; listed: boolean; listing: ListingResult | null };

export default function Create() {
  const connecting = useIsConnecting();
  const [form, setForm] = useState({ name: '', symbol: '', maxSupply: '100', price: '0.01', threshold: '1000' });
  const [isFree, setIsFree] = useState(false);
  const [taskKey, setTaskKey] = useState<TaskKey>(DEFAULT_TASK.key);
  const [image, setImage] = useState<Blob | null>(null);
  const [listPublicly, setListPublicly] = useState(true);
  const [storage, setStorage] = useState<ArtStorage | 'unknown' | null>(null);
  const [created, setCreated] = useState<Created | null>(null);
  const [step, setStep] = useState('');
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/art')
      .then((r) => r.json())
      .then((r) => setStorage(r.storage ?? 'unknown'))
      .catch(() => setStorage('unknown'));
  }, []);

  const task = findTask(taskKey)!;
  const threshold = task.requiresThreshold ? form.threshold : '';
  const rule = ruleHashFor(task, threshold);
  const busy = step !== '';
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!factoryAddress || !rule || !image || busy) return;
    setError('');
    setTxHash(null);
    try {
      setStep('Confirm the transaction in your wallet…');
      const { wallet, account } = await connectWallet();
      const { request } = await publicClient.simulateContract({
        account,
        address: factoryAddress,
        abi: factoryAbi,
        functionName: 'createDrop',
        args: [form.name, form.symbol, task.key, threshold, BigInt(form.maxSupply), isFree ? 0n : parseEther(form.price),rule.ruleHash, rule.bindData],
      });
      const hash = await wallet.writeContract(request);
      setTxHash(hash);
      setStep('Creating your drop on BSC…');
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new Error('Transaction reverted');
      const [log] = parseEventLogs({ abi: factoryAbi, eventName: 'DropCreated', logs: receipt.logs });
      const next: Created = { id: String(log.args.id), drop: log.args.drop, name: form.name, mode: task.mode, image, preview: URL.createObjectURL(image), art: null, listed: listPublicly || storage === 'none', listing: null };

      setCreated(next); // the drop exists now, so show the invite while the signatures complete
      // Public is the default and needs no record. Hiding goes first, to keep it off the feed.
      let listing: ListingResult | null = null;
      if (!next.listed) {
        setStep('Sign the message in your wallet to keep this drop off the Drops feed…');
        listing = await publishListing(next.id, next.drop, false);
        setCreated({ ...next, listing });
      }
      setStep('Sign the message in your wallet to publish the artwork…');
      setCreated({ ...next, listing, art: await publishArt(next.id, next.drop, image) });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setStep('');
    }
  }

  async function retryArt() {
    setStep('Publishing artwork…');
    const art = await publishArt(created!.id, created!.drop, created!.image);
    setCreated({ ...created!, art });
    setStep('');
  }

  async function retryListing() {
    setStep('Saving listing preference…');
    const listing = await publishListing(created!.id, created!.drop, false);
    setCreated({ ...created!, listing });
    setStep('');
  }

  if (created) {
    const path = `/drop/${created.id}`;
    const published = created.art?.saved === 'server';
    return (
      <div className="invite card">
        <p className="eyebrow">Drop #{created.id} is on-chain</p>
        <div className="art">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={created.preview} alt={`${created.name} artwork`} />
        </div>
        <div className="card-head">
          <h1>{created.name}</h1>
          <StatusBadge status={created.mode} />
        </div>
        {!created.art && <p role="status" className="notice">{step}</p>}
        {created.listing?.ok && <p className="muted small-text">Hidden from the Drops feed. The link below still works.</p>}
        {created.listing?.ok === false && (
          <div className="notice notice-bad" role="alert">
            <strong>This drop is still listed publicly.</strong> {created.listing.reason}
            <div className="actions">
              <button onClick={retryListing} disabled={busy || connecting}>{busy ? 'Working…' : 'Retry hiding it'}</button>
            </div>
          </div>
        )}
        {!published && created.art && (
          <div className="notice notice-bad" role="alert">
            <strong>Artwork is not public yet.</strong> {'reason' in created.art && created.art.reason}
            {created.art.saved === 'local' && ' A copy is saved in this browser only.'}
            <div className="actions">
              <button onClick={retryArt} disabled={busy || connecting}>{busy ? 'Publishing…' : 'Retry upload'}</button>
            </div>
          </div>
        )}
        <label>
          Share link
          <input readOnly value={new URL(path, window.location.origin).href} onFocus={(e) => e.target.select()} />
        </label>
        <div className="drop-actions">
          <CopyLink path={path} label="Copy invite link" className="" />
          {created.art && <Link href={path} className="button ghost">View drop</Link>}
        </div>
        <p className="small-text"><Link href="/my-drops">See all my drops →</Link></p>
      </div>
    );
  }

  return (
    <>
      <p className="eyebrow">Builder</p>
      <h1>Launch a drop</h1>
      <p className="lead">Add artwork, choose who can claim, and share the link.</p>
      <form onSubmit={submit} className="builder">
        <section className="card art-column">
          <h2>Artwork <span className="required">Required</span></h2>
          <ArtPicker onChange={setImage} disabled={busy} />
          <p className={`storage ${storage === 'blob' ? 'on' : storage === 'disk' || storage === 'none' ? 'off' : ''}`} role="status">
            <span className="dot" aria-hidden />
            {STORAGE_LABELS[storage ?? 'checking']}
          </p>
          <p className="muted small-text">Shown in zkDrop only, not in wallets or marketplaces (no token metadata).</p>
        </section>

        <div className="stack">
          <fieldset className="card" disabled={busy}>
            <legend className="sr-only">Drop details</legend>
            <h2>Details</h2>
            <div className="grid2">
              <label>Name<input {...field('name')} maxLength={64} placeholder="Genesis Builders" /></label>
              <label>Symbol<input {...field('symbol')} maxLength={12} placeholder="GEN" /></label>
              <label>Max supply<input {...field('maxSupply')} inputMode="numeric" pattern="[1-9][0-9]*" /></label>
              <div className="price-field">
                <div className="price-head">
                  <label htmlFor="price">Mint price (BNB)</label>
                  <div className="segmented" role="group" aria-label="Mint type">
                    <button type="button" className="small" aria-pressed={!isFree} onClick={() => setIsFree(false)}>Paid</button>
                    <button type="button" className="small" aria-pressed={isFree} onClick={() => setIsFree(true)}>Free</button>
                  </div>
                </div>
                {/* form.price is kept while Free, so switching back restores it. */}
                <input id="price" {...field('price')} value={isFree ? '0' : form.price} readOnly={isFree} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,18})?" />
                {isFree && <p className="muted small-text">Free mint. Claimers still pay network gas.</p>}
              </div>
            </div>
          </fieldset>

          <fieldset className="card" disabled={busy}>
            <legend className="sr-only">Gating condition</legend>
            <h2>Gating condition</h2>
            {OPTIONS.map((t) => (
              <label key={t.key} className={`option ${t.key === taskKey ? 'selected' : ''} ${isBlocked(t) ? 'blocked' : ''}`}>
                <input type="radio" name="task" checked={t.key === taskKey} disabled={isBlocked(t)} onChange={() => setTaskKey(t.key)} />
                <span>
                  {t.label}
                  {t.subtitle && <small className="option-subtitle">{t.subtitle}</small>}
                </span>
                {isBlocked(t) ? (
                  <span className="badge badge-unverified">🔒 LOCKED · {t.blockedBy}</span>
                ) : isUncalibrated(t) ? (
                  <span className="badge badge-unverified">NEEDS CALIBRATION</span>
                ) : (
                  <StatusBadge status={t.mode} />
                )}
              </label>
            ))}
            {task.requiresThreshold && (
              <label>Minimum volume<input {...field('threshold')} inputMode="decimal" /></label>
            )}
            {task.requiresThreshold && !isValidThreshold(threshold) && <p className="error">Enter a positive number.</p>}
            {task.mode === 'demo' && (
              <p className="muted small-text">
                For testing without a proof. The claim is simulated and no NFT can be minted, because the contract always
                requires a Primus attestation. Creating it is a real BSC transaction and costs gas.
              </p>
            )}
            {isUncalibrated(task) && (
              <p className="muted small-text">
                {task.label} needs calibration (below). Drops can be created once its rule is in the task catalog.
              </p>
            )}
          </fieldset>

          <fieldset className="card" disabled={busy}>
            <legend className="sr-only">Visibility</legend>
            <label className="check">
              <input
                type="checkbox"
                checked={listPublicly || storage === 'none'}
                disabled={storage === 'none'}
                onChange={(e) => setListPublicly(e.target.checked)}
              />
              List publicly on Drops
            </label>
            <p className="muted small-text">
              {storage === 'none'
                ? 'Hiding drops needs cloud storage, which is not configured here.'
                : 'Factory drops stay on-chain and open by direct link either way. Unchecking hides this one from the Drops feed (one extra signature); your creator page still shows it.'}
            </p>
          </fieldset>

          {!factoryAddress && <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
          <button className="wide" disabled={busy || connecting || !rule || !image || !factoryAddress}>
            {busy ? 'Working…' : isUncalibrated(task) ? 'Calibration required' : image ? 'Create on BSC' : 'Add artwork to continue'}
          </button>
          {step && <p role="status" className="muted">{step}</p>}
          {txHash && (
            <p className="small-text">
              <a href={`https://bscscan.com/tx/${txHash}`} target="_blank" rel="noreferrer">View transaction ↗</a>
            </p>
          )}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
      </form>

      {UNCALIBRATED_TASKS.length > 0 && (
        <details className="drawer card">
          <summary>Calibrate tasks (developers)</summary>
          {UNCALIBRATED_TASKS.map((t) => (
            <div key={t.key}>
              <h3>{t.label}</h3>
              {t.blockedBy && <p className="muted small-text">Locked: calibration currently fails with {t.blockedBy}.</p>}
              <Calibration task={t} />
            </div>
          ))}
        </details>
      )}
    </>
  );
}
