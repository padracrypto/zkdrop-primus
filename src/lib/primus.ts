import type { Address } from 'viem';
import type { Task } from '@/config/taskCatalog';

/** Runs a real zkTLS proof through the Primus browser extension. */
export async function runProof(task: Task, account: Address, attConditions?: unknown) {
  const config = await (await fetch('/api/primus/config')).json();
  if (!config.configured) throw new Error('Primus credentials are not configured on the server.');

  const { PrimusZKTLS } = await import('@primuslabs/zktls-js-sdk');
  const primus = new PrimusZKTLS();
  await primus.init(config.appId); // no secret in the browser

  const request = primus.generateRequestParams(task.templateId, account);
  if (attConditions) request.setAttConditions(attConditions as Parameters<typeof request.setAttConditions>[0]);

  const res = await fetch('/api/primus/sign', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ signParams: request.toJsonString() }),
  });
  const { signResult, error } = await res.json();
  if (!res.ok) throw new Error(error ?? 'Signing failed');

  const attestation = await primus.startAttestation(signResult);
  if (primus.verifyAttestation(attestation) !== true) throw new Error('Attestation signature check failed');
  return attestation;
}

export type Proof = Awaited<ReturnType<typeof runProof>>;

export function toContractAttestation(a: Proof) {
  return {
    recipient: a.recipient as Address,
    request: {
      url: a.request.url,
      header: a.request.header,
      method: a.request.method,
      body: a.request.body,
    },
    reponseResolve: a.reponseResolve.map((r) => ({
      keyName: r.keyName,
      parseType: r.parseType,
      parsePath: r.parsePath,
    })),
    data: a.data,
    attConditions: a.attConditions,
    timestamp: BigInt(a.timestamp),
    additionParams: a.additionParams,
    attestors: a.attestors.map((x) => ({ attestorAddr: x.attestorAddr as Address, url: x.url })),
    signatures: a.signatures as `0x${string}`[],
  };
}
