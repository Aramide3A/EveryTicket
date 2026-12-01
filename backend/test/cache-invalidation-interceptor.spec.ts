import { jest } from '@jest/globals';
import type { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of, throwError } from 'rxjs';

const invalidate = jest.fn(async (name: string) => { void name; });
jest.unstable_mockModule('../src/cache/public-cache.js', () => ({ invalidatePublic: invalidate }));
const { CacheInvalidationInterceptor } = await import('../src/cache/invalidate-interceptor.js');
const context = (method: string, url = '/api/v1/admin/events/1') => ({ switchToHttp: () => ({ getRequest: () => ({ method, url }) }) }) as unknown as ExecutionContext;
afterEach(() => invalidate.mockClear());

test('invalidates cached read models after a successful mutation', async () => {
  const interceptor = new CacheInvalidationInterceptor();
  await expect(lastValueFrom(interceptor.intercept(context('PATCH'), { handle: () => of({ ok: true }) }))).resolves.toEqual({ ok: true });
  expect(invalidate.mock.calls.map(([name]) => name).sort()).toEqual(['admin', 'organizer', 'public-events']);
});
test('does not invalidate on reads or failed mutations', async () => {
  const interceptor = new CacheInvalidationInterceptor();
  await lastValueFrom(interceptor.intercept(context('GET'), { handle: () => of('read') }));
  await expect(lastValueFrom(interceptor.intercept(context('POST'), { handle: () => throwError(() => new Error('failed')) }))).rejects.toThrow('failed');
  expect(invalidate).not.toHaveBeenCalled();
});

test('quotes do not invalidate and orders do not invalidate event metadata', async () => {
  const interceptor = new CacheInvalidationInterceptor();
  await lastValueFrom(interceptor.intercept(context('POST', '/api/v1/orders/quote'), { handle: () => of('quote') }));
  expect(invalidate).not.toHaveBeenCalled();
  await lastValueFrom(interceptor.intercept(context('POST', '/api/v1/orders'), { handle: () => of('order') }));
  expect(invalidate.mock.calls.map(([name]) => name).sort()).toEqual(['admin', 'organizer']);
});
