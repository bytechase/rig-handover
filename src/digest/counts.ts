import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RunStatus } from './types.js';

export type LineCounts = Record<RunStatus, number> & { bad: number };

function statusOf(line: string): RunStatus | null {
  try {
    const v: unknown = JSON.parse(line);
    if (typeof v !== 'object' || v === null) return null;
    const { at, job, status, owner, error } = v as Record<string, unknown>;
    if (typeof at !== 'string' || typeof job !== 'string') return null;
    if (owner !== null && typeof owner !== 'string') return null;
    if (error !== undefined && typeof error !== 'string') return null;
    return status === 'ok' || status === 'retry' || status === 'fail' ? status : null;
  } catch {
    return null;
  }
}

// Lines by status for one night. DigestRow can't give this: it doesn't split a job's runs into ok and fail.
export function countLines(runsDir: string, night: string): LineCounts | null {
  let text: string;
  try {
    text = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  } catch {
    return null;
  }
  const counts: LineCounts = { ok: 0, retry: 0, fail: 0, bad: 0 };
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    counts[statusOf(line) ?? 'bad'] += 1;
  }
  return counts;
}
