import { findTask } from '@/config/taskCatalog';
import { demoRuleHash, ruleHashFor } from '@/lib/rule';
import type { Hex } from 'viem';

export type DropStatus = 'live' | 'demo' | 'fallback' | 'unverified';

/** The creator controls the displayed metadata, so check it against the enforced hash. */
export function dropStatus(drop: { taskId: string; threshold: string; ruleHash: Hex }): DropStatus {
  const task = findTask(drop.taskId);
  if (!task) return 'unverified';
  // Google drops created while it was demo-only stay unmintable, even once the task is calibrated.
  if (task.key === 'GOOGLE_BUILDER' && drop.ruleHash === demoRuleHash(task.key)) return 'fallback';
  if (ruleHashFor(task, drop.threshold)?.ruleHash !== drop.ruleHash) return 'unverified';
  return task.mode;
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
