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
import { isValidThreshold, ruleHashFor } from '@/lib/rule';

const isLocked = (t: Task) => t.mode === 'live' && !t.rule;
const OPEN_TASKS = TASKS.filter((t) => !isLocked(t));
const LOCKED_TASKS = TASKS.filter(isLocked);

const STORAGE_LABELS = {
  blob: 'Cloud artwork storage active',
  disk: 'Cloud storage inactive: saved on this server’s disk',
  none: 'Cloud storage inactive: artwork stays in this browser',
  unknown: 'Artwork storage status unavailable',
  checking: 'Checking artwork storage…',
};

type Created = { id: string; drop: Address; name: string; mode: Task['mode']; image: Blob; preview: string; art: PublishResult | null };

export default function Create() {
  const connecting = useIsConnecting();
  const [form, setForm] = useState({ name: '', symbol: '', maxSupply: '100', price: '0.01', threshold: '1000' });
  const [taskKey, setTaskKey] = useState<TaskKey>(OPEN_TASKS[0].key);
  const [image, setImage] = useState<Blob | null>(null);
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
        args: [form.name, form.symbol, task.key, threshold, BigInt(form.maxSupply), parseEther(form.price), rule.ruleHash, rule.bindData],
      });
      const hash = await wallet.writeContract(request);
      setTxHash(hash);
      setStep('Creating your drop on BSC…');
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new Error('Transaction reverted');
      const [log] = parseEventLogs({ abi: factoryAbi, eventName: 'DropCreated', logs: receipt.logs });
      const next: Created = { id: String(log.args.id), drop: log.args.drop, name: form.name, mode: task.mode, image, preview: URL.createObjectURL(image), art: null };

      setStep('Sign the message in your wallet to publish the artwork…');
      setCreated(next); // the drop exists now, so show the invite while the artwork uploads
      setCreated({ ...next, art: await publishArt(next.id, next.drop, image) });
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
        {!created.art && <p role="status" className="notice">Sign the message in your wallet to publish the artwork…</p>}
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
              <label>Mint price (BNB)<input {...field('price')} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,18})?" /></label>
            </div>
          </fieldset>

          <fieldset className="card" disabled={busy}>
            <legend className="sr-only">Gating condition</legend>
            <h2>Gating condition</h2>
            {OPEN_TASKS.map((t) => (
              <label key={t.key} className={`option ${t.key === taskKey ? 'selected' : ''}`}>
                <input type="radio" name="task" checked={t.key === taskKey} onChange={() => setTaskKey(t.key)} />
                <span>{t.label}</span>
                <StatusBadge status={t.mode} />
              </label>
            ))}
            {task.requiresThreshold && (
              <label>Minimum volume<input {...field('threshold')} inputMode="decimal" /></label>
            )}
            {task.requiresThreshold && !isValidThreshold(threshold) && <p className="error">Enter a positive number.</p>}
            {task.mode === 'fallback' && (
              <p className="muted small-text">Demo only: can’t be minted on-chain, and creating it still costs gas.</p>
            )}
            {LOCKED_TASKS.length > 0 && (
              <p className="muted small-text">
                🔒 {LOCKED_TASKS.map((t) => t.label).join(' and ')}: locked until calibrated (Primus error 00013).
              </p>
            )}
          </fieldset>

          {!factoryAddress && <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
          <button className="wide" disabled={busy || connecting || !rule || !image || !factoryAddress}>
            {busy ? 'Working…' : image ? 'Create on BSC' : 'Add artwork to continue'}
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

      {LOCKED_TASKS.length > 0 && (
        <details className="drawer card">
          <summary>Calibrate locked tasks (developers)</summary>
          {LOCKED_TASKS.map((t) => (
            <div key={t.key}>
              <h3>{t.label}</h3>
              <Calibration task={t} />
            </div>
          ))}
        </details>
      )}
    </>
  );
}
