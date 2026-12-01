import { jest } from '@jest/globals';
import { finalizePaidOrder } from '../src/payments/finalize-paid-order.js';

test('late finalization does not issue tickets when a hold has expired', async () => {
  const paidAt = new Date('2030-01-01T00:00:00Z');
  const checkedAt = new Date('2030-01-01T00:11:00Z');
  const update = jest.fn(async () => ({}));
  const createMany = jest.fn(async () => ({}));
  const tx = {
    $queryRaw: async (strings: TemplateStringsArray) => {
      const sql = strings.join('?');
      if (sql.includes('clock_timestamp')) return [{ checkedAt }];
      if (sql.includes('FROM ticket_type')) return [{ id: 'vip' }];
      return [{ id: 'order', status: 'PENDING_PAYMENT', eventId: 'event', buyerName: 'A', buyerEmail: 'a@example.test' }];
    },
    ticket: { count: async () => 0, createMany },
    paymentAttempt: { findUniqueOrThrow: async () => ({ id: 'attempt' }), update },
    orderLine: { findMany: async () => [{ ticketTypeId: 'vip', ticketTypeName: 'VIP', unitPriceKobo: 100, quantity: 1 }] },
    inventoryHold: { findMany: async () => [{ ticketTypeId: 'vip', quantity: 1, expiresAt: new Date('2030-01-01T00:10:00Z') }], deleteMany: async () => ({ count: 1 }) },
    order: { update },
  };
  const database = { $transaction: async (callback: (value: typeof tx) => unknown) => callback(tx) };
  await expect(finalizePaidOrder({ database: database as never, paymentReference: 'payment', gatewayTransactionId: 'gateway', paidAt })).resolves.toEqual({ orderStatus: 'PAID_NEEDS_RESOLUTION', ticketsIssued: 0 });
  expect(createMany).not.toHaveBeenCalled();
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: 'PAID_NEEDS_RESOLUTION' } }));
});
