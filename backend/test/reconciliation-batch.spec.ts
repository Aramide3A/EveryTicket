import { jest } from '@jest/globals';
import { reconcilePendingPayments } from '../src/payments/payment-lifecycle.js';

test('a failed verification does not prevent later attempts from being checked', async () => {
  const findMany = jest.fn(async () => [{ reference: 'first' }, { reference: 'second' }]);
  const updateMany = jest.fn(async () => ({ count: 1 }));
  const database = { paymentAttempt: { findMany, updateMany, findUnique: async () => ({ expectedAmountKobo: 100, currency: 'NGN', order: { status: 'PENDING_PAYMENT' } }) } };
  const gateway = { verifyTransaction: async (reference: string) => { if (reference === 'first') throw new Error('temporary'); return { reference, amountKobo: 100, currency: 'NGN', status: 'pending' as const }; } };
  const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    await expect(reconcilePendingPayments({ database: database as never, gateway: gateway as never, now: new Date('2030-01-01T00:00:00Z') })).resolves.toEqual({ checked: 2, paid: 0, needsResolution: 0 });
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  } finally { spy.mockRestore(); }
});
