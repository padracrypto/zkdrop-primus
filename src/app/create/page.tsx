'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { parseEther, parseEventLogs } from 'viem';
import Calibration from '@/components/Calibration';
import { TASKS, findTask, type TaskKey } from '@/config/taskCatalog';
import { connectWallet, factoryAbi, factoryAddress, publicClient } from '@/lib/chain';
import { isValidThreshold, ruleHashFor } from '@/lib/rule';

export default function Create() {
  const router = useRouter();
  const [form, setForm] = useState({ name: '', symbol: '', maxSupply: '100', price: '0.01', threshold: '1000' });
  const [taskKey, setTaskKey] = useState<TaskKey>('X_ACCOUNT_OWNERSHIP');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const task = findTask(taskKey)!;
  const threshold = task.requiresThreshold ? form.threshold : '';
  const rule = ruleHashFor(task, threshold);
  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
    required: true,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!factoryAddress || !rule) return;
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
      const x = err as { shortMessage?: string; message: string };
      setError(x.shortMessage ?? x.message);
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Create drop</h1>
      <form onSubmit={submit}>
        <label>Name<input {...field('name')} maxLength={64} /></label>
        <label>Symbol<input {...field('symbol')} maxLength={12} /></label>
        <label>Max supply<input {...field('maxSupply')} inputMode="numeric" pattern="[1-9][0-9]*" /></label>
        <label>Mint price (BNB)<input {...field('price')} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,18})?" /></label>
        <label>
          Gating task
          <select value={taskKey} onChange={(e) => setTaskKey(e.target.value as TaskKey)}>
            {TASKS.map((t) => (
              <option key={t.key} value={t.key}>{t.label}{t.mode === 'fallback' ? ' (fallback demo)' : ''}</option>
            ))}
          </select>
        </label>
        {task.requiresThreshold && (
          <label>Minimum volume<input {...field('threshold')} inputMode="decimal" /></label>
        )}
        {task.requiresThreshold && !isValidThreshold(threshold) && <p className="error">Enter a positive number.</p>}
        {task.mode === 'fallback' && (
          <p><span className="badge">FALLBACK DEMO</span> Nobody can mint from this drop on-chain. You would still pay gas to create it.</p>
        )}
        {task.mode === 'live' && !task.rule && <p className="error">This task is not calibrated, so drops cannot be created yet.</p>}
        {!factoryAddress && <p className="error">NEXT_PUBLIC_FACTORY_ADDRESS is not set.</p>}
        <button disabled={busy || !rule || !factoryAddress}>{busy ? 'Creating…' : 'Create on BSC'}</button>
        {error && <p className="error">{error}</p>}
      </form>
      {task.mode === 'live' && !task.rule && <Calibration key={task.key} task={task} />}
    </>
  );
}
