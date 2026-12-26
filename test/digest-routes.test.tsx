// Plan morning-digest § 2d (issue #6): both digest routes, through the real reader, on a temp runs dir.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const NORMAL = '2026-10-28';
const EMPTY = '2026-10-29';
const BAD = '2026-10-30';
const MISSING = '2026-12-01';

const line = (at: string, job: string, status: string, owner: string | null, error?: string) =>
  JSON.stringify(error === undefined ? { at, job, status, owner } : { at, job, status, owner, error });

// Lines are written out of job order, and bravo has three retries before its ok.
const normalLines = [
  line('2026-10-28T03:00:00+01:00', 'delta', 'ok', null),
  line('2026-10-28T01:00:00+01:00', 'bravo', 'retry', 'ben'),
  line('2026-10-28T01:05:00+01:00', 'charlie', 'ok', 'cy'),
  line('2026-10-28T01:10:00+01:00', 'bravo', 'retry', 'ben'),
  line('2026-10-28T01:15:00+01:00', 'alpha', 'ok', 'ada'),
  line('2026-10-28T01:20:00+01:00', 'bravo', 'retry', 'ben'),
  line('2026-10-28T01:25:00+01:00', 'bravo', 'ok', 'ben'),
  line('2026-10-28T02:00:00+01:00', 'charlie', 'fail', 'cy', 'disk full'),
];

const badLines = [
  line('2026-10-30T01:00:00+01:00', 'echo', 'ok', 'ada'),
  '{"at":"2026-10-30T01:05:00+01:00","job":"echo","sta', // truncated mid-object
  line('2026-10-30T01:10:00+01:00', 'echo', 'ok', 'ada'),
];

let runsDir: string;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  runsDir = mkdtempSync(path.join(os.tmpdir(), 'rig-'));
  writeFileSync(path.join(runsDir, `${NORMAL}.jsonl`), normalLines.join('\n') + '\n');
  writeFileSync(path.join(runsDir, `${EMPTY}.jsonl`), '');
  writeFileSync(path.join(runsDir, `${BAD}.jsonl`), badLines.join('\n') + '\n');
  app = createApp({
    adapter: 'shim',
    installed: '2026-10-29T14:06:00+01:00',
    beatEverySeconds: 60,
    runsDir,
  });
});

afterAll(() => {
  rmSync(runsDir, { recursive: true, force: true });
});

// Job names of the body rows in the page's table, in page order.
const pageJobs = (html: string) => [...html.matchAll(/<tr(?: class="\w+")?><td>([^<]*)<\/td>/g)].map((m) => m[1]);

describe('GET /digest/:night (page), real reader', () => {
  it('200 for a normal night, with sorted rows and the retry and fail marks', async () => {
    const res = await app.request(`/digest/${NORMAL}`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain(`<h1>${NORMAL}</h1>`);
    expect(pageJobs(html)).toEqual(['alpha', 'bravo', 'charlie', 'delta']);
    // bravo: 3 retries -> marked; charlie: last status fail -> marked; alpha and delta are not.
    expect(html).toMatch(/<tr class="warn"><td>bravo<\/td>/);
    expect(html).toMatch(/<tr class="warn"><td>charlie<\/td>/);
    expect(html).toMatch(/<tr><td>alpha<\/td>/);
    expect(html).toMatch(/<tr><td>delta<\/td>/);
    expect(html).toContain('disk full');
    expect(html).not.toContain('could not be read');
  });

  it('404 for a night with no file', async () => {
    const res = await app.request(`/digest/${MISSING}`);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('no digest for this night');
  });

  it('says nothing ran for the empty night', async () => {
    const res = await app.request(`/digest/${EMPTY}`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<p>nothing ran</p>');
    expect(html).not.toContain('<table>');
  });

  it('200 for the bad-line night, and says 1 line could not be read', async () => {
    const res = await app.request(`/digest/${BAD}`);
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('1 line could not be read');
    expect(pageJobs(html)).toEqual(['echo']);
  });
});

describe('GET /api/digest/:night (JSON), real reader', () => {
  it('200 for a normal night, with the rows the reader produces', async () => {
    const res = await app.request(`/api/digest/${NORMAL}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.night).toBe(NORMAL);
    expect(body.badLines).toBe(0);
    expect(body.rows.map((r: { job: string }) => r.job)).toEqual(['alpha', 'bravo', 'charlie', 'delta']);
    expect(body.rows[1]).toEqual({
      job: 'bravo',
      owner: 'ben',
      runs: 4,
      retries: 3,
      lastStatus: 'ok',
      lastError: null,
      firstAt: '2026-10-28T01:00:00+01:00',
      lastAt: '2026-10-28T01:25:00+01:00',
    });
    expect(body.rows[2]).toMatchObject({ job: 'charlie', lastStatus: 'fail', lastError: 'disk full' });
    expect(body.rows[3]).toMatchObject({ job: 'delta', owner: null, lastError: null });
  });

  it('404 for a night with no file', async () => {
    const res = await app.request(`/api/digest/${MISSING}`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'no such night' });
  });

  it('200 with rows [] for the empty night', async () => {
    const res = await app.request(`/api/digest/${EMPTY}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ night: EMPTY, rows: [], badLines: 0 });
  });

  it('200 for the bad-line night, with badLines 1', async () => {
    const res = await app.request(`/api/digest/${BAD}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.badLines).toBe(1);
    expect(body.rows.map((r: { job: string }) => r.job)).toEqual(['echo']);
  });
});

describe('page and JSON agree', () => {
  it('list the same jobs in the same order for the normal night', async () => {
    const html = await (await app.request(`/digest/${NORMAL}`)).text();
    const json = await (await app.request(`/api/digest/${NORMAL}`)).json();
    expect(pageJobs(html)).toEqual(json.rows.map((r: { job: string }) => r.job));
  });
});
