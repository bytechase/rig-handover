import { Hono } from 'hono';
import { loadConfig, type RigConfig } from './config.js';
import { readNight } from './digest/read.js';
import type { ReadNight } from './digest/types.js';
import { lane } from './lane.js';
import { readStatus } from './status.js';
import { Layout } from './views/layout.js';
import { StatusBoard } from './views/status.js';

export function createApp(config: RigConfig = loadConfig(), deps: { readNight?: ReadNight } = {}) {
  const app = new Hono();
  const read = deps.readNight ?? readNight;

  app.get('/health', (c) => c.json({ ok: true, lane: lane().id }));

  app.get('/', (c) =>
    c.html(
      <Layout title="status" lane={lane()}>
        <StatusBoard status={readStatus(config)} />
      </Layout>,
    ),
  );

  app.get('/api/digest/:night', (c) => {
    const night = c.req.param('night');
    // Only a date may reach the reader: it becomes a file name under runsDir.
    const digest = /^\d{4}-\d{2}-\d{2}$/.test(night) ? read(config.runsDir, night) : null;
    return digest ? c.json(digest) : c.json({ error: 'no such night' }, 404);
  });

  return app;
}
