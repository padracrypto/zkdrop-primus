'use client';
import { useState } from 'react';
import Stepper from '@/components/Stepper';
import type { Task } from '@/config/taskCatalog';

/** Simulation only: no proof is generated and no transaction is sent. */
export default function FallbackDemo({ task }: { task: Task }) {
  const [step, setStep] = useState(0);
  const open = task.mode === 'demo';
  return (
    <section className="card claim simulated">
      <div className="card-head">
        <h2>Claim</h2>
        <span className={`badge badge-${open ? 'demo' : 'fallback'}`}>SIMULATED — NOT A REAL PROOF</span>
      </div>
      <Stepper steps={['Verify', 'Claim NFT']} current={step} />
      <p className="muted">
        {open ? 'This demo has no gate.' : `This ${task.label} drop has no live verification.`} This walks through the flow
        only: no zkTLS proof, no transaction, no NFT, no BNB spent.
      </p>
      {step === 0 && <button className="wide" onClick={() => setStep(1)}>{open ? 'Simulate eligibility' : 'Simulate verification'}</button>}
      {step === 1 && <button className="wide" onClick={() => setStep(2)}>Simulate claim</button>}
      {step === 2 && (
        <>
          <p className="notice" role="status">Demo complete. Nothing was minted.</p>
          <button className="ghost wide" onClick={() => setStep(0)}>Start over</button>
        </>
      )}
      {step > 0 && (
        <details className="drawer">
          <summary>Simulated output</summary>
          <pre>{JSON.stringify(open ? { simulated: true, gate: null } : { simulated: true, templateId: task.templateId, jsonPath: task.jsonPath }, null, 2)}</pre>
        </details>
      )}
    </section>
  );
}
