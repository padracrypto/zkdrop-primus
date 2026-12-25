import { encodeAbiParameters, keccak256, stringToBytes, toHex, zeroHash, type Hex } from 'viem';
import type { Task } from '@/config/taskCatalog';

export const isValidThreshold = (v: string) => /^(0|[1-9]\d{0,14})(\.\d{1,8})?$/.test(v);

/**
 * Marker no attestation can hash to, so such a drop can never mint on-chain.
 * The prefix is stored in existing drops: do not change it.
 */
export const demoRuleHash = (taskKey: string): Hex => keccak256(toHex(`FALLBACK_DEMO:${taskKey}`));

/** Must stay byte-for-byte equal to GatedDrop.computeRuleHash. */
export function ruleHashFor(task: Task, threshold: string): { ruleHash: Hex; bindData: boolean } | null {
  if (task.mode === 'demo') return { ruleHash: demoRuleHash(task.key), bindData: false };
  const rule = task.rule;
  if (!rule) return null;
  const bindData = !!task.requiresThreshold;
  if (bindData && (!rule.passingData || !rule.conditionField || !isValidThreshold(threshold))) return null;

  const encoded = encodeAbiParameters(
    [
      { type: 'string' },
      { type: 'string' },
      { type: 'string' },
      {
        type: 'tuple[]',
        components: [
          { name: 'keyName', type: 'string' },
          { name: 'parseType', type: 'string' },
          { name: 'parsePath', type: 'string' },
        ],
      },
      { type: 'string' },
      { type: 'bytes32' },
    ],
    [
      rule.url,
      rule.method,
      rule.body,
      rule.responses,
      rule.attConditions.replaceAll('__THRESHOLD__', threshold),
      bindData ? keccak256(stringToBytes(rule.passingData!)) : zeroHash,
    ],
  );
  return { ruleHash: keccak256(encoded), bindData };
}
