import { findTask } from '@/config/taskCatalog';
import { ruleHashFor } from '@/lib/rule';
import type { Hex } from 'viem';

export type DropStatus = 'live' | 'fallback' | 'unverified';

/** The creator controls the displayed metadata, so check it against the enforced hash. */
export function dropStatus(drop: { taskId: string; threshold: string; ruleHash: Hex }): DropStatus {
  const task = findTask(drop.taskId);
  if (!task || ruleHashFor(task, drop.threshold)?.ruleHash !== drop.ruleHash) return 'unverified';
  return task.mode;
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
