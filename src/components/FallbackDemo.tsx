'use client';
import { useState } from 'react';
import type { Task } from '@/config/taskCatalog';

/** Simulation only: no proof is generated and no transaction is sent. */
export default function FallbackDemo({ task }: { task: Task }) {
  const [step, setStep] = useState<'start' | 'proved' | 'minted'>('start');
  return (
    <section>
      <p><span className="badge">FALLBACK DEMO — NOT A REAL PROOF</span></p>
      <p className="note">
        {task.label} has no live verification. These buttons only simulate the flow: no zkTLS proof, no transaction, no
        NFT, no BNB spent.
      </p>
      <button onClick={() => setStep('proved')} disabled={step !== 'start'}>1. Simulate proof</button>
      <button onClick={() => setStep('minted')} disabled={step !== 'proved'}>2. Simulate mint</button>
      {step !== 'start' && <pre>{JSON.stringify({ simulated: true, templateId: task.templateId, jsonPath: task.jsonPath }, null, 2)}</pre>}
      {step === 'minted' && <p>Demo complete. Nothing was minted.</p>}
    </section>
  );
}
