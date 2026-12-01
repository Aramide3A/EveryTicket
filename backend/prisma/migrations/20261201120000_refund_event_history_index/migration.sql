-- Supports event-scoped organizer refund history ordered by request time.
CREATE INDEX "refund_request_organizerProfileId_eventId_requestedAt_idx"
ON "refund_request" ("organizerProfileId", "eventId", "requestedAt");
