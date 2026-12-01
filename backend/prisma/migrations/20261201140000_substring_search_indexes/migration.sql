-- Prisma's case-insensitive contains filters use ILIKE with leading wildcards.
-- Trigram indexes support these searches; ordinary B-tree indexes do not.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "event_title_trgm_idx" ON "event" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "event_description_trgm_idx" ON "event" USING GIN ("description" gin_trgm_ops);
CREATE INDEX "event_slug_trgm_idx" ON "event" USING GIN ("slug" gin_trgm_ops);
CREATE INDEX "auth_user_name_trgm_idx" ON "auth_user" USING GIN ("name" gin_trgm_ops);
CREATE INDEX "auth_user_email_trgm_idx" ON "auth_user" USING GIN ("email" gin_trgm_ops);
CREATE INDEX "order_reference_trgm_idx" ON "order" USING GIN ("reference" gin_trgm_ops);
CREATE INDEX "order_buyer_name_trgm_idx" ON "order" USING GIN ("buyerName" gin_trgm_ops);
CREATE INDEX "order_buyer_email_trgm_idx" ON "order" USING GIN ("buyerEmail" gin_trgm_ops);
CREATE INDEX "payment_attempt_reference_trgm_idx" ON "payment_attempt" USING GIN ("reference" gin_trgm_ops);
CREATE INDEX "payout_transfer_reference_trgm_idx" ON "payout_request" USING GIN ("transferReference" gin_trgm_ops);
