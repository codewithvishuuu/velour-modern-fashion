-- Consolidate order cancellation enforcement onto the single guard trigger
-- created in 20260824030806_secure-order-cancellation.sql. An earlier,
-- ad-hoc trigger (created outside the migration history) enforced only the
-- basic transition rule; guard_order_cancellation is a strict superset (it
-- also protects order fields and stamps canceled_from_status). Drop the
-- legacy trigger and its function to keep a single source of truth.

DROP TRIGGER IF EXISTS trg_enforce_order_cancellation ON public.orders;

DROP FUNCTION IF EXISTS public.enforce_order_cancellation();
