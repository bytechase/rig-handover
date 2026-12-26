// Plan morning-digest § 1. The contract every part of § 2 builds against: commit this first.

/** One line of runs/<night>.jsonl, after parsing. */
export type RunStatus = 'ok' | 'retry' | 'fail';

export type RunLine = {
  at: string; // ISO 8601 with the log's own offset; never converted to UTC
  job: string;
  status: RunStatus;
  owner: string | null;
  error?: string;
};

/** One row per job for the night. */
export type DigestRow = {
  job: string;
  owner: string | null; // null renders as "—"
  runs: number; // lines for this job, any status
  retries: number; // lines with status "retry"
  lastStatus: RunStatus;
  lastError: string | null; // error of the latest line that had one; null renders as "—"
  firstAt: string;
  lastAt: string;
};

export type Night = {
  night: string; // YYYY-MM-DD
  rows: DigestRow[]; // sorted by job
  badLines: number; // lines that didn't parse: counted, never thrown
};

/**
 * Implemented in src/digest/read.ts as `export const readNight: ReadNight` (issue #2).
 * Reads runs/<night>.jsonl. Returns null when the night has no file (the routes answer 404).
 * An empty file returns a Night with no rows ("nothing ran").
 */
export type ReadNight = (runsDir: string, night: string) => Night | null;
