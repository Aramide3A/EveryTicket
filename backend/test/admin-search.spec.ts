import { jest } from "@jest/globals";

import { pageAdministrationEvents, pageAdministrationPayoutRequests, pageAdministrationRefundRequests } from '../src/admin/administration.js';
import { pageAuditLogs } from '../src/audit/audit-log.js';

describe('administrator list search', () => {
  it.each([
    ['event', pageAdministrationEvents],
    ['refundRequest', pageAdministrationRefundRequests],
    ['payoutRequest', pageAdministrationPayoutRequests],
  ] as const)('filters and counts matching %s records before pagination', async (model, operation) => {
    const findMany = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return []; });
    const count = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return 0; });
    const database = {
      applicationProfile: { findFirst: jest.fn(async () => ({ id: 'admin' })) },
      [model]: { findMany, count },
      $transaction: (operations: Promise<unknown>[]) => Promise.all(operations),
    };
    await operation({ database: database as never, adminProfileId: 'admin', query: '  Lagos  ', page: 2, pageSize: 10, skip: 10 });
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ OR: expect.any(Array) }), skip: 10, take: 10 }));
    expect(count).toHaveBeenCalledWith({ where: findMany.mock.calls[0][0].where });
    expect(JSON.stringify(findMany.mock.calls[0][0].where)).toContain('Lagos');
  });
  it('searches admin audit records and preserves organizer isolation', async () => {
    const findMany = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return []; });
    const count = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return 0; });
    const database = { applicationProfile: { findFirst: jest.fn(async () => ({ id: 'profile' })) }, auditLog: { findMany, count } };
    await pageAuditLogs({ database: database as never, profileId: 'profile', role: 'ADMIN', query: 'refund', page: 1, pageSize: 10 });
    expect(findMany.mock.calls[0][0].where.OR).toHaveLength(3);
    expect(count).toHaveBeenCalledWith({ where: findMany.mock.calls[0][0].where });
    await pageAuditLogs({ database: database as never, profileId: 'profile', role: 'ORGANIZER', query: 'refund', page: 1, pageSize: 10 });
    expect(findMany.mock.calls[1][0].where).toEqual({ actorProfileId: 'profile' });
  });
});

describe('administrator user role filter', () => {
  it('combines name search with primary or additional role', async () => {
    const findMany = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return []; });
    const count = jest.fn(async (input: { where: Record<string, unknown> }) => { void input; return 0; });
    const database = { applicationProfile: { findFirst: async () => ({ id: 'admin' }), findMany, count }, $transaction: (operations: Promise<unknown>[]) => Promise.all(operations) };
    const { pageAdministrationProfiles } = await import('../src/admin/administration.js');
    await pageAdministrationProfiles({ database: database as never, adminProfileId: 'admin', query: 'Ada', role: 'ORGANIZER', page: 1, pageSize: 10, skip: 0 });
    expect(findMany.mock.calls[0][0].where).toEqual({
      OR: [{ user: { name: { contains: 'Ada', mode: 'insensitive' } } }, { user: { email: { contains: 'Ada', mode: 'insensitive' } } }],
      AND: [{ OR: [{ role: 'ORGANIZER' }, { roles: { has: 'ORGANIZER' } }] }],
    });
    expect(count).toHaveBeenCalledWith({ where: findMany.mock.calls[0][0].where });
  });
});
