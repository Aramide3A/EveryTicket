import { cachedPublic, closePublicCache, invalidatePublic } from '../src/cache/public-cache.js';

afterEach(() => { closePublicCache(); delete process.env.REDIS_URL; });
test('falls back to the source when cache is not configured', async () => {
  delete process.env.REDIS_URL;
  let calls = 0;
  const load = async () => ++calls;
  await expect(cachedPublic('test', 60, load)).resolves.toBe(1);
  await expect(cachedPublic('test', 60, load)).resolves.toBe(2);
  await expect(invalidatePublic('test')).resolves.toBeUndefined();
});
test('does not fail reads on an invalid cache URL', async () => {
  process.env.REDIS_URL = 'not a url';
  await expect(cachedPublic('test', 60, async () => 'database')).resolves.toBe('database');
});
