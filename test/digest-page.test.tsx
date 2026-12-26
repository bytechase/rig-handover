import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { DigestRow, Night, ReadNight } from '../src/digest/types.js';

const config = { adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60, runsDir: 'runs' };

const row = (job: string, over: Partial<DigestRow> = {}): DigestRow => ({
  job,
  owner: 'ada',
  runs: 1,
  retries: 0,
  lastStatus: 'ok',
  lastError: null,
  firstAt: '2026-10-28T01:00:00+01:00',
  lastAt: '2026-10-28T02:00:00+01:00',
  ...over,
});

const get = (night: Night | null, path = '/digest/2026-10-28') => {
  const readNight: ReadNight = () => night;
  return createApp(config, { readNight }).request(path);
};

const night = (rows: DigestRow[], badLines = 0): Night => ({ night: '2026-10-28', rows, badLines });

// The body rows of the table, as [job, class] in page order.
const bodyRows = (html: string) =>
  [...html.matchAll(/<tr(?: class="(\w+)")?><td>([^<]*)<\/td>/g)].map((m) => [m[2], m[1] ?? '']);

describe('digest page', () => {
  it('renders rows sorted by job and marks 3+ retries and a last fail', async () => {
    const res = await get(
      night([
        row('delta', { retries: 2 }),
        row('charlie', { lastStatus: 'fail', lastError: 'disk full' }),
        row('alpha'),
        row('bravo', { retries: 3 }),
      ]),
    );
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<h1>2026-10-28</h1>');
    expect(bodyRows(html)).toEqual([
      ['alpha', ''],
      ['bravo', 'warn'],
      ['charlie', 'warn'],
      ['delta', ''],
    ]);
    expect(html).toContain('disk full');
    expect(html).toContain('2026-10-28T01:00:00+01:00');
    expect(html).not.toContain('could not be read');
  });

  it('shows — for a null owner and a null error', async () => {
    const html = await (await get(night([row('alpha', { owner: null })]))).text();
    expect(html).toContain('<td>alpha</td><td>—</td><td>1</td><td>0</td><td>ok</td><td>—</td>');
  });

  it('says nothing ran for an empty night, and counts bad lines', async () => {
    const res = await get(night([], 1));
    const html = await res.text();
    expect(res.status).toBe(200);
    expect(html).toContain('<p>nothing ran</p>');
    expect(html).toContain('1 line could not be read');
    expect(html).not.toContain('<table>');
  });

  it('answers 404 for a night with no file', async () => {
    expect((await get(null)).status).toBe(404);
  });

  it('answers 404 for a night that is not a date, without reading', async () => {
    const readNight: ReadNight = () => {
      throw new Error('should not be read');
    };
    const res = await createApp(config, { readNight }).request('/digest/latest');
    expect(res.status).toBe(404);
  });
});
