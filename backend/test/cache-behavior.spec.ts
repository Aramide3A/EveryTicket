import { jest } from '@jest/globals';

const values = new Map<string, string>();
class FakeRedis {
  status = 'ready';
  on() { return this; }
  async connect() { return undefined; }
  disconnect() { return undefined; }
  async get(key: string) { return values.get(key) ?? null; }
  async set(key: string, value: string) { values.set(key, value); return 'OK'; }
  async eval(_script: string, _count: number, key: string, windowMs: number) { const next = Number(values.get(key) ?? 0) + 1; values.set(key, String(next)); return [next, windowMs]; }
  async incr(key: string) { const next = Number(values.get(key) ?? 0) + 1; values.set(key, String(next)); return next; }
}
jest.unstable_mockModule('ioredis', () => ({ Redis: FakeRedis }));
const { cachedScoped, invalidatePublic, closePublicCache, consumeSharedRateLimit } = await import('../src/cache/public-cache.js');

afterEach(() => { closePublicCache(); values.clear(); delete process.env.REDIS_URL; });

test('scopes cached results by principal and invalidates the whole namespace', async () => {
  process.env.REDIS_URL = 'rediss://cache.example.test';
  let loads = 0;
  const load = async () => ({ version: ++loads });
  await expect(cachedScoped('admin', ['admin-a', '/users?page=1'], 10, load)).resolves.toEqual({ version: 1 });
  await expect(cachedScoped('admin', ['admin-a', '/users?page=1'], 10, load)).resolves.toEqual({ version: 1 });
  await expect(cachedScoped('admin', ['admin-b', '/users?page=1'], 10, load)).resolves.toEqual({ version: 2 });
  await invalidatePublic('admin');
  await expect(cachedScoped('admin', ['admin-a', '/users?page=1'], 10, load)).resolves.toEqual({ version: 3 });
  expect([...values.keys()].join(' ')).not.toContain('admin-a');
});

test('a read started before invalidation cannot repopulate the new version', async () => {
  process.env.REDIS_URL = 'rediss://cache.example.test';
  let finish: ((value: string) => void) | undefined;
  const slow = cachedScoped('admin', ['a'], 10, () => new Promise<string>((resolve) => { finish = resolve; }));
  while (!finish) await Promise.resolve();
  await invalidatePublic('admin');
  finish('old');
  await slow;
  await expect(cachedScoped('admin', ['a'], 10, async () => 'new')).resolves.toBe('new');
});


test('shared rate limits count requests and isolate identities', async () => {
  process.env.REDIS_URL = 'rediss://cache.example.test';
  await expect(consumeSharedRateLimit('checkout', 'one', 1, 60000)).resolves.toEqual({ allowed: true, retryAfterSeconds: 60 });
  await expect(consumeSharedRateLimit('checkout', 'one', 1, 60000)).resolves.toEqual({ allowed: false, retryAfterSeconds: 60 });
  await expect(consumeSharedRateLimit('checkout', 'two', 1, 60000)).resolves.toEqual({ allowed: true, retryAfterSeconds: 60 });
});
