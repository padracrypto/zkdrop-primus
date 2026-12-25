'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { parseEther, parseEventLogs } from 'viem';
import Calibration from '@/components/Calibration';
import { useIsConnecting } from '@/components/useWallet';
import { TASKS, findTask, type Task, type TaskKey } from '@/config/taskCatalog';
import { connectWallet, errorMessage, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { isValidThreshold, ruleHashFor } from '@/lib/rule';

const isLocked = (t: Task) => t.mode === 'live' && !t.rule;

export default function Create() {
  const router = useRouter();
  const connecting = useIsConnecting();
  const [form, setForm] = useState({ name: '', symbol: '', maxSupply: '100', price: '0.01', threshold: '1000' });
  const [taskKey, setTaskKey] = useState<TaskKey>('X_ACCOUNT_OWNERSHIP');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const task = findTask(taskKey)!;
  const locked = isLocked(task);
  const threshold = task.requiresThreshold ? form.threshold : '';
  const rule = ruleHashFor(task, threshold);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!factoryAddress || !rule || busy) return;
    setBusy(true);
    setError('');
    try {
      const { wallet, account } = await connectWallet();
      const { request } = await publicClient.simulateContract({
        account,
        address: factoryAddress,
        abi: factoryAbi,
        functionName: 'createDrop',
        args: [form.name, form.symbol, task.key, threshold, BigInt(form.maxSupply), parseEther(form.price), rule.ruleHash, rule.bindData],
      });
      const hash = await wallet.writeContract(request);
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      if (receipt.status !== 'success') throw new Error('Transaction reverted');
      const [log] = parseEventLogs({ abi: factoryAbi, eventName: 'DropCreated', logs: receipt.logs });
      router.push(`/drop/${log.args.id}`);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="narrow">
      <h1>Create drop</h1>
      <p className="muted">Pick a gating task, then set the drop details.</p>
      <form onSubmit={submit}>
        <fieldset className="card">
          <legend>1. Gating task</legend>
          {TASKS.map((t) => (
            <label key={t.key} className={`option ${t.key === taskKey ? 'selected' : ''}`}>
              <input type="radio" name="task" checked={t.key === taskKey} onChange={() => setTaskKey(t.key)} disabled={busy} />
              <span>{t.label}</span>
              {isLocked(t) ? (
                <span className="chip">🔒 Locked</span>
              ) : t.mode === 'fallback' ? (
                <span className="badge badge-fallback">FALLBACK DEMO</span>
              ) : (
                <span className="chip chip-ok">Ready</span>
              )}
            </label>
          ))}
          {locked && (
            <div className="notice" role="status">
              <strong>{task.label} is locked.</strong> It has not been calibrated: the app does not yet know the exact
              request a real proof makes, so it cannot set the on-chain rule. Creating drops stays disabled until a
              developer adds that rule to the task catalog.
            </div>
          )}
          {task.mode === 'fallback' && (
            <div className="notice">
              Nobody can mint from this drop on-chain. You would still pay gas to create it.
            </div>
          )}
        </fieldset>

        <fieldset className="card" disabled={locked || busy}>
          <legend>2. Drop details</legend>
          <div className="grid2">
            <label>Name<input {...field('name')} maxLength={64} /></label>
            <label>Symbol<input {...field('symbol')} maxLength={12} /></label>
            <label>Max supply<input {...field('maxSupply')} inputMode="numeric" pattern="[1-9][0-9]*" /></label>
            <label>Mint price (BNB)<input {...field('price')} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,18})?" /></label>
          </div>
          {task.requiresThreshold && (
            <label>Minimum volume<input {...field('threshold')} inputMode="decimal" /></label>
          )}
          {task.requiresThreshold && !isValidThreshold(threshold) && <p className="error">Enter a positive number.</p>}
        </fieldset>

        {!factoryAddress && <p className="notice notice-bad">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
        <button className="wide" disabled={busy || connecting || !rule || !factoryAddress}>
          {busy ? 'Creating…' : locked ? 'Locked: task not calibrated' : 'Create on BSC'}
        </button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
      {locked && <Calibration key={task.key} task={task} />}
    </div>
  );
}
