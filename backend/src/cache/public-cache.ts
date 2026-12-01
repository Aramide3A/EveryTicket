import { createHash } from 'node:crypto';
import { Redis } from 'ioredis';

let client: Redis | undefined;
function redis(): Redis | undefined {
  if (!process.env.REDIS_URL) return undefined;
  if (!client) {
    try {
      const url = new URL(process.env.REDIS_URL);
      if (url.protocol !== 'rediss:' && !(url.protocol === 'redis:' && (url.hostname === 'railway.internal' || url.hostname.endsWith('.railway.internal')))) return undefined;
      client = new Redis(process.env.REDIS_URL, { lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0, connectTimeout: 500, commandTimeout: 500 });
      client.on('error', () => { console.error(JSON.stringify({ level: 'error', message: 'Redis cache connection error' })); });
      void client.connect().catch(() => undefined);
    } catch { return undefined; }
  }
  return client;
}

export async function cachedPublic<T>(name: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const connection = redis();
  if (!connection || connection.status !== 'ready') return load();
  let version: string;
  try {
    version = (await connection.get(`everyticket:cache:version:${name}`)) ?? '0';
    const cached = await connection.get(`everyticket:cache:${name}:${version}`);
    if (cached !== null) return JSON.parse(cached) as T;
  } catch { return load(); }
  const value = await load();
  try { await connection.set(`everyticket:cache:${name}:${version}`, JSON.stringify(value), 'EX', ttlSeconds); } catch { /* A cache failure must not fail the request. */ }
  return value;
}

export async function invalidatePublic(name: string): Promise<void> {
  const connection = redis();
  if (!connection || connection.status !== 'ready') return;
  try { await connection.incr(`everyticket:cache:version:${name}`); } catch { console.error(JSON.stringify({ level: 'error', message: 'Redis cache invalidation failed', namespace: name })); }
}

export function closePublicCache(): void {
  client?.disconnect();
  client = undefined;
}

/** Key data includes the authenticated principal and query parameters and is never stored in clear text. */
export function cachedScoped<T>(namespace: string, key: unknown, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const digest = createHash('sha256').update(JSON.stringify(key)).digest('hex');
  return cachedVersioned(namespace, digest, ttlSeconds, load);
}

async function cachedVersioned<T>(namespace: string, digest: string, ttlSeconds: number, load: () => Promise<T>): Promise<T> {
  const connection = redis();
  if (!connection || connection.status !== 'ready') return load();
  let version: string;
  try {
    version = (await connection.get(`everyticket:cache:version:${namespace}`)) ?? '0';
    const value = await connection.get(`everyticket:cache:${namespace}:${version}:${digest}`);
    if (value !== null) return JSON.parse(value) as T;
  } catch { return load(); }
  const value = await load();
  try { await connection.set(`everyticket:cache:${namespace}:${version}:${digest}`, JSON.stringify(value), 'EX', ttlSeconds); } catch { /* Cache failure falls back to the database. */ }
  return value;
}

/** Atomic rate limit on the shared Redis instance, with local fallback when unavailable. */
export async function consumeSharedRateLimit(action: string, identity: string, limit: number, windowMs: number): Promise<{ allowed: boolean; retryAfterSeconds: number } | null> {
  const connection = redis();
  if (!connection || connection.status !== 'ready') return null;
  const digest = createHash('sha256').update(JSON.stringify([action, identity])).digest('hex');
  const script = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('PTTL',KEYS[1])}";
  try {
    const result = await connection.eval(script, 1, `everyticket:ratelimit:${digest}`, windowMs) as [number, number];
    return { allowed: result[0] <= limit, retryAfterSeconds: Math.max(1, Math.ceil(result[1] / 1000)) };
  } catch { return null; }
}
