ALTER TABLE "payment_attempt" ADD COLUMN "reconcileAfter" TIMESTAMP(3);
CREATE INDEX "payment_attempt_status_reconcileAfter_createdAt_idx" ON "payment_attempt"("status", "reconcileAfter", "createdAt");
