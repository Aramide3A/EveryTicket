import { jest } from '@jest/globals';
import { getAdministrationSummary } from '../src/admin/administration.js';

test('summary uses database aggregates and treats empty totals as zero', async () => {
  const orders = jest.fn(async () => ({ _count: { _all: 2 }, _sum: { totalKobo: 1500, platformFeeKobo: 30 } }));
  const refunds = jest.fn(async () => ({ _sum: { totalRefundKobo: null } }));
  const payouts = jest.fn(async () => ({ _sum: { requestedAmountKobo: 500 } }));
  const database = { applicationProfile: { findFirst: async () => ({ id: 'admin' }) }, order: { aggregate: orders }, refundRequest: { aggregate: refunds }, payoutRequest: { aggregate: payouts } };
  await expect(getAdministrationSummary({ database: database as never, adminProfileId: 'admin' })).resolves.toEqual({ paidOrderCount: 2, totalPaidKobo: 1500, platformFeeRevenueKobo: 30, refundLiabilityKobo: 0, payoutLiabilityKobo: 500 });
  expect(orders).toHaveBeenCalledTimes(1);
  expect(refunds).toHaveBeenCalledTimes(1);
  expect(payouts).toHaveBeenCalledTimes(1);
});
