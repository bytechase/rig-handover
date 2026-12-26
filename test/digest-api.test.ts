import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { Night, ReadNight } from '../src/digest/types.js';

const config = { adapter: 'shim', installed: '2026-10-29T14:06:00+01:00', beatEverySeconds: 60, runsDir: 'some-runs' };

// Jobs deliberately out of order: the route must pass the reader's rows through, not re-sort them.
const night: Night = {
  night: '2026-10-28',
  rows: ['sync', 'backup'].map((job) => ({
    job,
    owner: null,
    runs: 2,
    retries: 1,
    lastStatus: 'ok',
    lastError: null,
    firstAt: '2026-10-28T01:00:00+01:00',
    lastAt: '2026-10-28T02:00:00+01:00',
  })),
  badLines: 1,
};

function get(path: string, result: Night | null) {
  const calls: Parameters<ReadNight>[] = [];
  const readNight: ReadNight = (...args) => {
    calls.push(args);
    return result;
  };
  return { res: createApp(config, { readNight }).request(path), calls };
}

describe('digest JSON', () => {
  it('returns exactly what the reader returned', async () => {
    const { res, calls } = get('/api/digest/2026-10-28', night);
    const response = await res;
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(night);
    expect(calls).toEqual([['some-runs', '2026-10-28']]);
  });

  it('answers 404 for a night with no file', async () => {
    const response = await get('/api/digest/2026-10-27', null).res;
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'no such night' });
  });

  it.each(['yesterday', '2026-10-28.jsonl', '26-10-28', '..%2F2026-10-28'])(
    'answers 404 for the malformed night %s without reading',
    async (bad) => {
      const { res, calls } = get(`/api/digest/${bad}`, night);
      const response = await res;
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: 'no such night' });
      expect(calls).toEqual([]);
    },
  );
});
