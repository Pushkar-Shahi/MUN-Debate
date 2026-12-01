// Demo mode keeps its data in the browser. It is loaded through Vite, as the app loads it.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const stored = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, String(value)),
    removeItem: (key: string) => void stored.delete(key),
  },
});

process.env.VITE_DEMO = 'true';
const vite = await createServer({ configFile: false, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, ws: false, watch: null } });
const api = await vite.ssrLoadModule('/src/services/api.ts');
after(() => vite.close());

test('a removed sample item stays removed', async () => {
  const before = (await api.fetchSavedEvents()).data;
  assert.ok(before.length > 1);
  await api.deleteSavedEvent(before[0].id);

  for (let i = 0; i < 2; i++) {
    const ids = (await api.fetchSavedEvents()).data.map((s: any) => s.id);
    assert.equal(ids.length, before.length - 1);
    assert.ok(!ids.includes(before[0].id));
  }
});

test('changes to a sample source are kept', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = (async () => new Response('<rss></rss>')) as typeof fetch;
  const started = new Date().toISOString();
  try {
    await api.triggerSourceSync('src_lawctopus');
  } finally {
    globalThis.fetch = real;
  }
  const source = (await api.fetchSources()).data.find((s: any) => s.id === 'src_lawctopus');
  assert.ok(source.last_successful_check >= started, source.last_successful_check);
});
