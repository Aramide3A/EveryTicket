import { jest } from '@jest/globals';
import { getPublicEvent, listPublicEvents } from '../src/events/event-catalogue.js';

const now = new Date('2030-01-01T00:00:00Z');
const event = { id: 'event', slug: 'event', title: 'Event', description: 'Details', city: 'Lagos', state: 'Lagos', venue: 'Hall', address: 'Address', timeZone: 'Africa/Lagos', startAt: new Date('2030-02-01'), endAt: new Date('2030-02-02'), category: { name: 'Music', slug: 'music' }, organizer: { user: { name: 'Organizer' } }, media: [], ticketTypes: [{ id: 'vip', name: 'VIP', description: null, priceKobo: 1000, salesStartAt: null, salesEndAt: null, maxPerOrder: null, capacity: 20, _count: { tickets: 5 } }] };

test('public event list subtracts live ticket counts and grouped holds', async () => {
  const groupBy = jest.fn(async () => [{ ticketTypeId: 'vip', _sum: { quantity: 4 } }]);
  const database = { event: { findMany: async () => [event], count: async () => 1 }, inventoryHold: { groupBy }, $transaction: async (callback: (tx: unknown) => unknown) => callback(database) };
  const result = await listPublicEvents({ database: database as never, now });
  expect(result.items[0].availableTickets).toBe(11);
  expect(groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { ticketTypeId: { in: ['vip'] }, expiresAt: { gt: now } } }));
});

test('event details recheck visibility and availability with fresh holds', async () => {
  const groupBy = jest.fn(async () => [{ ticketTypeId: 'vip', _sum: { quantity: 7 } }]);
  const database = { event: { findFirst: async () => event, findUniqueOrThrow: async () => event }, inventoryHold: { groupBy }, $transaction: async (callback: (tx: unknown) => unknown) => callback(database) };
  const result = await getPublicEvent({ database: database as never, slug: 'event', now });
  expect(result?.ticketTypes[0].availableTickets).toBe(8);
  expect(groupBy).toHaveBeenCalledTimes(1);
});
