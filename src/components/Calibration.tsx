'use client';
import { useState } from 'react';
import type { Task } from '@/config/taskCatalog';
import { useIsConnecting } from '@/components/useWallet';
import { connectWallet, errorMessage } from '@/lib/chain';
import { runProof } from '@/lib/primus';

/** Developer helper: run a real proof and print the fields to copy into the task catalog. */
export default function Calibration({ task }: { task: Task }) {
  const [conditions, setConditions] = useState('');
  const [output, setOutput] = useState('');
  const [busy, setBusy] = useState(false);
  const connecting = useIsConnecting();

  async function run() {
    setBusy(true);
    setOutput('');
    try {
      const { account } = await connectWallet();
      const a = await runProof(task, account, conditions ? JSON.parse(conditions) : undefined);
      const { url, method, body } = a.request;
      setOutput(
        JSON.stringify(
          { url, method, body, responses: a.reponseResolve, attConditions: a.attConditions, data: a.data, additionParams: a.additionParams, timestamp: a.timestamp },
          null,
          2,
        ),
      );
    } catch (e) {
      setOutput(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="dev-panel">
      <summary>Calibration (developer)</summary>
      <p className="muted">
        This task has no on-chain rule yet. Run a proof, then copy the result into src/config/taskCatalog.ts. The output
        may contain your own account data.
      </p>
      {task.requiresThreshold && (
        <label>
          Request conditions (JSON, optional)
          <input value={conditions} onChange={(e) => setConditions(e.target.value)} placeholder='[[{"field":"<keyName>","op":">=","value":"1000"}]]' />
        </label>
      )}
      <button type="button" onClick={run} disabled={busy || connecting}>{busy ? 'Proving…' : 'Run calibration proof'}</button>
      {output && <pre>{output}</pre>}
    </details>
  );
}
