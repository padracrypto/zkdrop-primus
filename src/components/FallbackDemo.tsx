'use client';
import { useState } from 'react';
import type { Task } from '@/config/taskCatalog';

/** Simulation only: no proof is generated and no transaction is sent. */
export default function FallbackDemo({ task }: { task: Task }) {
  const [step, setStep] = useState<'start' | 'proved' | 'minted'>('start');
  return (
    <section className="card simulated">
      <h2>Simulated demo</h2>
      <p><span className="badge badge-fallback">FALLBACK DEMO — NOT A REAL PROOF</span></p>
      <p className="muted">
        {task.label} has no live verification. These buttons only simulate the flow: no zkTLS proof, no transaction, no
        NFT, no BNB spent.
      </p>
      <div className="actions">
        <button className="ghost" onClick={() => setStep('proved')} disabled={step !== 'start'}>Simulate proof</button>
        <button className="ghost" onClick={() => setStep('minted')} disabled={step !== 'proved'}>Simulate mint</button>
      </div>
      {step !== 'start' && <pre>{JSON.stringify({ simulated: true, templateId: task.templateId, jsonPath: task.jsonPath }, null, 2)}</pre>}
      {step === 'minted' && <p role="status">Demo complete. Nothing was minted.</p>}
    </section>
  );
}
