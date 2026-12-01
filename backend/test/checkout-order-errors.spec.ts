import { createCheckoutOrder } from '../src/checkout/checkout-order.js';

const now = new Date('2031-01-01T10:00:00Z');
const input = {
  eventId: 'event', reference: 'reference', buyer: { name: 'Buyer', email: 'buyer@example.com' },
  items: [{ ticketTypeId: 'ticket', quantity: 1 }], now, holdExpiresAt: new Date('2031-01-01T10:10:00Z'),
};
const event = { id: 'event', startAt: new Date('2032-01-01T00:00:00Z') };
const fee = { mode: 'FIXED', fixedAmountKobo: 0, appliesToFreeOrder: false };

function databaseFor(eventResult: unknown, feeResult: unknown, ticketResults: unknown[]) {
  const transaction = {
    event: { findFirst: async () => eventResult },
    platformFeeRule: { findFirst: async () => feeResult },
    ticketType: { findMany: async () => ticketResults },
  };
  return { $transaction: async (callback: (value: typeof transaction) => unknown) => callback(transaction) } as unknown as Parameters<typeof createCheckoutOrder>[0]['database'];
}

describe('order creation checkout errors', () => {
  it.each([
    ['unavailable event', null, fee, [], 404],
    ['ended event', { ...event, startAt: now }, fee, [], 409],
    ['missing fee rule', event, null, [], 503],
    ['missing ticket type', event, fee, [], 404],
    ['unavailable quantity', event, fee, [{ id: 'ticket', maxPerOrder: 0, salesStartAt: null, salesEndAt: null }], 409],
  ])('reports %s with HTTP %i', async (_label, eventResult, feeResult, tickets, status) => {
    await expect(createCheckoutOrder({ ...input, database: databaseFor(eventResult, feeResult, tickets as unknown[]) })).rejects.toMatchObject({ status });
  });
});
