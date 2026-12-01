import { invalidatePublic } from './cache/public-cache.js';
import { cleanupCarouselImages } from './media/carousel-operations.js';
import { Queue, Worker } from 'bullmq';
import { createDatabaseClient, getSharedDatabaseClient } from './persistence/prisma-client.js';
import { reconcilePendingPayments } from './payments/payment-lifecycle.js';
import { createPaystackGateway } from './payments/paystack-gateway.js';
import { readPaymentReconciliationInterval } from './payments/reconciliation-config.js';
import { removeExpiredMediaUploads } from './media/event-media-operations.js';
import { deliverPendingNotifications } from './worker/notification-delivery.js';
import { createR2ObjectStore } from './worker/r2-object-store.js';
import { createResendEmailSender } from './worker/resend-email-sender.js';
import { processPendingTicketDocuments } from './worker/ticket-document-delivery.js';
import { readWorkerConfig } from './worker/worker-config.js';
import { executeWorkerJob } from './worker/worker-dispatch.js';
import { scheduleRecurringWork } from './worker/worker-schedule.js';

export async function startWorker(environment: NodeJS.ProcessEnv): Promise<{ close(): Promise<void> }> {
  const config = readWorkerConfig(environment);
  async function withDatabase<T>(callback: (database: ReturnType<typeof createDatabaseClient>) => Promise<T>): Promise<T> {
    return callback(getSharedDatabaseClient(config.databaseUrl));
  }
  const connection = { url: config.redisUrl, maxRetriesPerRequest: null };
  const queue = new Queue('everythingticket-worker', { connection });
  const gateway = createPaystackGateway({ secretKey: config.paystackSecretKey });
  const sender = createResendEmailSender({ config: config.resend });
  const objectStore = createR2ObjectStore({ config: config.r2 });

  const worker = new Worker('everythingticket-worker', async (job) => {
    let shouldInvalidateFinance = false;
    const result = await executeWorkerJob({
    name: job.name,
    handlers: {
      reconcilePayments: async () => withDatabase(async (database) => { const outcome = await reconcilePendingPayments({ database, gateway, now: new Date() }); shouldInvalidateFinance = outcome.checked > 0; }),
      deliverNotifications: async () => withDatabase((database) => deliverPendingNotifications({ database, sender, ticketStore: objectStore, publicAppUrl: config.publicAppUrl, now: new Date(), maxAttempts: config.notificationMaxAttempts }).then(() => undefined)),
      generateTicketDocuments: async () => withDatabase((database) => processPendingTicketDocuments({ database, objectStore, ticketCredentialSecret: config.admissionTokenSecret, now: new Date() }).then(() => undefined)),
      removeExpiredMedia: async () => withDatabase(async (database) => {
        const results = await Promise.allSettled([
          removeExpiredMediaUploads({ database, deleteObject: (objectKey) => objectStore.deletePublicObject({ objectKey }), now: new Date() }),
          cleanupCarouselImages({ database, deleteObject: (objectKey) => objectStore.deleteCarouselObject({ objectKey }), now: new Date() }),
        ]);
        const failures = results.filter((result) => result.status === 'rejected').map((result) => result.reason);
        if (failures.length) throw new AggregateError(failures, 'media cleanup failed');
      }),
    },
  });
    if (shouldInvalidateFinance) await Promise.all([invalidatePublic('admin'), invalidatePublic('organizer')]);
    return result;
  }, { connection });

  worker.on('failed', (job, error) => {
    console.error(JSON.stringify({ level: 'error', message: 'worker job failed', jobName: job?.name, jobId: job?.id, error: error.message }));
  });

  try {
    await scheduleRecurringWork({
      queue,
      paymentReconciliationIntervalMs: readPaymentReconciliationInterval(environment.PAYMENT_RECONCILIATION_INTERVAL_MS),
      notificationPollIntervalMs: config.notificationIntervalMs,
      documentPollIntervalMs: config.documentPollIntervalMs,
      mediaCleanupIntervalMs: config.mediaCleanupIntervalMs,
    });
  } catch (error) {
    await Promise.allSettled([worker.close(), queue.close()]);
    throw error;
  }

  return { close: async () => { await Promise.all([worker.close(), queue.close()]); } };
}
