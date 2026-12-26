import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseLine } from './read.js';
import type { RunStatus } from './types.js';

export type LineCounts = Record<RunStatus, number> & { bad: number };

// Lines by status for one night. DigestRow can't give this: it doesn't split a job's runs into ok and fail.
// Uses the reader's own parseLine, so the board and the digest agree on which lines are bad.
export function countLines(runsDir: string, night: string): LineCounts | null {
  let text: string;
  try {
    text = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  } catch {
    return null;
  }
  const counts: LineCounts = { ok: 0, retry: 0, fail: 0, bad: 0 };
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    counts[parseLine(line)?.status ?? 'bad'] += 1;
  }
  return counts;
}
